import request from 'supertest';
import app from '../app.js';
import userModel from '../src/models/user.model.js';
import visitorModel from '../src/models/visitor.model.js';
import visitorSessionModel from '../src/models/visitorSession.model.js';

describe('Visitor & Session Analytics Tracking', () => {
    const visitorA = 'visitor-alpha-12345';
    const visitorB = 'visitor-bravo-67890';
    const sessionA1 = 'session-alpha-00001';
    const sessionA2 = 'session-alpha-00002';
    const sessionB1 = 'session-bravo-00001';

    const createAdminToken = async () => {
        const res = await request(app)
            .post('/api/v1/auth/signup')
            .send({
                email: 'analytics-admin@example.com',
                password: 'Password123!',
                displayName: 'Analytics Admin',
                confirmPassword: 'Password123!',
                passwordKeySalt: 'salt-admin',
                encryptedAESKey: 'key-admin',
            });
        await userModel.findByIdAndUpdate(res.body.data.id, { isAdmin: true });
        return res.body.token;
    };

    describe('POST /api/v1/analytics/track', () => {
        it('rejects missing or invalid visitorId/sessionId', async () => {
            const res = await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: 'bad', sessionId: '' });

            expect(res.statusCode).toEqual(400);
        });

        it('ignores bot user agents without persisting records', async () => {
            const res = await request(app)
                .post('/api/v1/analytics/track')
                .set('User-Agent', 'Googlebot/2.1 (+http://www.google.com/bot.html)')
                .send({ visitorId: visitorA, sessionId: sessionA1 });

            expect(res.statusCode).toEqual(200);
            expect(res.body.status).toEqual('ignored');
            expect(await visitorModel.countDocuments()).toEqual(0);
            expect(await visitorSessionModel.countDocuments()).toEqual(0);
        });

        it('tracks unique visitors and deduplicates refreshes in the same session', async () => {
            const first = await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA1 });

            expect(first.statusCode).toEqual(200);
            expect(first.body).toEqual({
                status: 'success',
                isNewVisitor: true,
                isNewSession: true,
            });

            // Repeat ping in the exact same session (page refresh)
            const second = await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA1 });

            expect(second.statusCode).toEqual(200);
            expect(second.body).toEqual({
                status: 'success',
                isNewVisitor: false,
                isNewSession: false,
            });

            const visitor = await visitorModel.findOne({ visitorId: visitorA });
            expect(visitor.sessionCount).toEqual(1);
            expect(visitor.pageViewCount).toEqual(2);

            const session = await visitorSessionModel.findOne({ sessionId: sessionA1 });
            expect(session.pageViews).toEqual(2);
        });

        it('increments sessions but not unique visitors when a visitor returns with a new session', async () => {
            await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA1 });

            const returning = await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA2 });

            expect(returning.statusCode).toEqual(200);
            expect(returning.body).toEqual({
                status: 'success',
                isNewVisitor: false,
                isNewSession: true,
            });

            expect(await visitorModel.countDocuments()).toEqual(1);
            expect(await visitorSessionModel.countDocuments()).toEqual(2);

            const visitor = await visitorModel.findOne({ visitorId: visitorA });
            expect(visitor.sessionCount).toEqual(2);
        });

        it('rejects mismatched visitor/session pairs without mutating either record', async () => {
            await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA1 });

            const mismatch = await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorB, sessionId: sessionA1 });

            expect(mismatch.statusCode).toEqual(409);
            expect(await visitorModel.countDocuments({ visitorId: visitorB })).toEqual(0);
            const session = await visitorSessionModel.findOne({ sessionId: sessionA1 });
            expect(session.visitorId).toEqual(visitorA);
            expect(session.pageViews).toEqual(1);
        });

        it('recovers visitor sessionCount from stored sessions on retry', async () => {
            // Simulate a session document saved while visitor write had failed
            await visitorSessionModel.create({
                sessionId: sessionA1,
                visitorId: visitorA,
                startedAt: new Date(),
                lastSeenAt: new Date(),
                pageViews: 1,
            });

            const retry = await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA1 });

            expect(retry.statusCode).toEqual(200);
            expect(retry.body.isNewSession).toBe(false);

            const visitor = await visitorModel.findOne({ visitorId: visitorA });
            expect(visitor.sessionCount).toEqual(1);
            expect(visitor.pageViewCount).toEqual(2);
        });

        it('does not inflate sessionCount when signup links a visitor before tracking', async () => {
            const signupRes = await request(app)
                .post('/api/v1/auth/signup')
                .send({
                    email: 'early-signup@example.com',
                    password: 'Password123!',
                    displayName: 'Early Signup',
                    confirmPassword: 'Password123!',
                    passwordKeySalt: 'salt-early',
                    encryptedAESKey: 'key-early',
                    visitorId: visitorA,
                });
            expect(signupRes.statusCode).toEqual(201);

            const trackRes = await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA1 });
            expect(trackRes.statusCode).toEqual(200);

            const visitor = await visitorModel.findOne({ visitorId: visitorA });
            expect(visitor.sessionCount).toEqual(1);
            expect(visitor.pageViewCount).toEqual(1);

            const session = await visitorSessionModel.findOne({ sessionId: sessionA1 });
            expect(session.user.toString()).toEqual(signupRes.body.data.id);
        });

        it('rejects concurrent mismatched visitor/session requests with 409', async () => {
            const [resA, resB] = await Promise.all([
                request(app)
                    .post('/api/v1/analytics/track')
                    .send({ visitorId: visitorA, sessionId: sessionA1 }),
                request(app)
                    .post('/api/v1/analytics/track')
                    .send({ visitorId: visitorB, sessionId: sessionA1 }),
            ]);

            const statuses = [resA.statusCode, resB.statusCode].sort();
            expect(statuses).toEqual([200, 409]);

            const session = await visitorSessionModel.findOne({ sessionId: sessionA1 });
            expect(session).toBeTruthy();
        });

        it('reconciles session user when visitor switches accounts concurrently', async () => {
            const userARes = await request(app)
                .post('/api/v1/auth/signup')
                .send({
                    email: 'switch-a@example.com',
                    password: 'Password123!',
                    displayName: 'Switch A',
                    confirmPassword: 'Password123!',
                    passwordKeySalt: 'salt-sa',
                    encryptedAESKey: 'key-sa',
                    visitorId: visitorA,
                });
            expect(userARes.statusCode).toEqual(201);

            await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA1 });

            // User B signs in with the same visitorId
            const userBRes = await request(app)
                .post('/api/v1/auth/signup')
                .send({
                    email: 'switch-b@example.com',
                    password: 'Password123!',
                    displayName: 'Switch B',
                    confirmPassword: 'Password123!',
                    passwordKeySalt: 'salt-sb',
                    encryptedAESKey: 'key-sb',
                    visitorId: visitorA,
                });
            expect(userBRes.statusCode).toEqual(201);

            const sessionAfterSwitch = await visitorSessionModel.findOne({ sessionId: sessionA1 });
            expect(sessionAfterSwitch.user.toString()).toEqual(userBRes.body.data.id);
        });
    });

    describe('Conversion attribution & admin stats', () => {
        it('links visitor to user on signup and computes conversion ratio accurately', async () => {
            // Visitor A visits twice across two sessions and signs up
            await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA1 });
            await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorA, sessionId: sessionA2 });

            // Visitor B visits once and does NOT sign up
            await request(app)
                .post('/api/v1/analytics/track')
                .send({ visitorId: visitorB, sessionId: sessionB1 });

            // Visitor A signs up
            const signupRes = await request(app)
                .post('/api/v1/auth/signup')
                .send({
                    email: 'converted@example.com',
                    password: 'Password123!',
                    displayName: 'Converted User',
                    confirmPassword: 'Password123!',
                    passwordKeySalt: 'salt-conv',
                    encryptedAESKey: 'key-conv',
                    visitorId: visitorA,
                });
            expect(signupRes.statusCode).toEqual(201);

            const linkedVisitor = await visitorModel.findOne({ visitorId: visitorA });
            expect(linkedVisitor.converted).toBe(true);
            expect(linkedVisitor.user.toString()).toEqual(signupRes.body.data.id);

            // Admin fetches stats
            const adminToken = await createAdminToken();
            const statsRes = await request(app)
                .get('/api/v1/admin/stats')
                .set('Authorization', `Bearer ${adminToken}`);

            expect(statsRes.statusCode).toEqual(200);
            expect(statsRes.body.uniqueVisitorsLifetime).toEqual(2);
            expect(statsRes.body.uniqueVisitors24h).toEqual(2);
            expect(statsRes.body.returningVisitors).toEqual(1);
            expect(statsRes.body.uniqueSessionsLifetime).toEqual(3);
            expect(statsRes.body.totalPageViews).toEqual(3);
            expect(statsRes.body.convertedVisitors).toEqual(1);
            expect(statsRes.body.conversionRatio).toEqual(50);

            const currentMonth = new Date().toISOString().slice(0, 7);
            const monthEntry = statsRes.body.monthlyActivity.find((m) => m.date === currentMonth);
            expect(monthEntry).toBeDefined();
            expect(monthEntry.visitors).toEqual(2);
            expect(monthEntry.sessions).toEqual(3);
        });
    });
});
