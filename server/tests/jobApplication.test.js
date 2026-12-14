
import request from 'supertest';
import app from '../app.js';
import mongoose from 'mongoose';


describe('Job Application Endpoints', () => {
    const testUser = {
        email: 'jobtest@example.com',
        password: 'Password123!',
        displayName: 'Job Test User',
        confirmPassword: 'Password123!',
        passwordKeySalt: 'dummy-salt',
        encryptedAESKey: 'dummy-encrypted-key'
    };

    let token;
    let jobId;

    beforeEach(async () => {
        const res = await request(app).post('/api/v1/auth/signup').send(testUser);
        token = res.body.token;
    });

    describe('POST /api/v1/job-applications', () => {
        it('should create a new job application', async () => {
            const newJob = {
                company: 'Test Corp',
                role: 'Developer',
                location: 'Remote',
                status: 'Applied',
                interviewStage: 'Screening',
                nextInterviewDate: new Date().toISOString()
            };

            const res = await request(app)
                .post('/api/v1/job-applications')
                .set('Authorization', `Bearer ${token}`)
                .send(newJob);

            expect(res.statusCode).toEqual(201);
            expect(res.body.data.company).toEqual(newJob.company);
            expect(res.body.data.interviewStage).toEqual(newJob.interviewStage);

            jobId = res.body.data.id; // Save for later tests
        });

        it('should fail validation if required fields missing', async () => {
            const res = await request(app)
                .post('/api/v1/job-applications')
                .set('Authorization', `Bearer ${token}`)
                .send({ company: 'Incomplete' });

            expect(res.statusCode).toEqual(500);
        });
    });

    describe('GET /api/v1/job-applications', () => {
        beforeEach(async () => {
            const newJob = { company: 'Test Corp', role: 'Dev', location: 'Remote', status: 'Applied', interviewStage: 'Screening' };
            await request(app).post('/api/v1/job-applications').set('Authorization', `Bearer ${token}`).send(newJob);
        });

        const createJob = (company, appliedOn, status = 'Applied') => request(app)
            .post('/api/v1/job-applications')
            .set('Authorization', `Bearer ${token}`)
            .send({ company, role: 'Developer', location: 'Remote', status, appliedOn });

        it('should return all job applications for user', async () => {
            const res = await request(app)
                .get('/api/v1/job-applications')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toEqual(200);
            expect(Array.isArray(res.body.data)).toBeTruthy();
            expect(res.body.data.length).toBeGreaterThan(0);
        });

        it('filters applications by a bounded appliedOn date range alongside status and pagination', async () => {
            await createJob('Before range', '2025-01-01T23:59:59.999Z');
            await createJob('Start boundary', '2025-01-02T00:00:00.000Z');
            await createJob('End boundary', '2025-01-03T23:59:59.999Z');
            await createJob('After range', '2025-01-04T00:00:00.000Z');
            await createJob('Other status', '2025-01-02T12:00:00.000Z', 'Rejected');

            const res = await request(app)
                .get('/api/v1/job-applications')
                .query({
                    startDate: '2025-01-02T00:00:00.000Z',
                    endDate: '2025-01-03T23:59:59.999Z',
                    status: 'Applied',
                    sort: 'appliedOn',
                    page: 1,
                    limit: 10,
                })
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.map((job) => job.company)).toEqual(['Start boundary', 'End boundary']);
        });

        it('supports start-only and end-only appliedOn ranges', async () => {
            await createJob('Before start', '2098-12-31T23:59:59.999Z');
            await createJob('Newer', '2099-01-03T00:00:00.000Z');
            await createJob('Older', '2000-01-01T00:00:00.000Z');

            const startOnly = await request(app)
                .get('/api/v1/job-applications')
                .query({ 'appliedOn[gte]': '2099-01-02' })
                .set('Authorization', `Bearer ${token}`);
            const endOnly = await request(app)
                .get('/api/v1/job-applications')
                .query({ 'appliedOn[lte]': '2000-01-02' })
                .set('Authorization', `Bearer ${token}`);

            expect(startOnly.statusCode).toBe(200);
            expect(startOnly.body.data.map((job) => job.company)).toEqual(['Newer']);
            expect(endOnly.statusCode).toBe(200);
            expect(endOnly.body.data.map((job) => job.company)).toEqual(['Older']);
        });
    });

    describe('GET /api/v1/job-applications/:id', () => {
        beforeEach(async () => {
            const newJob = { company: 'Test Corp 2', role: 'Dev', location: 'Remote', status: 'Applied', interviewStage: 'Screening' };
            const res = await request(app).post('/api/v1/job-applications').set('Authorization', `Bearer ${token}`).send(newJob);
            jobId = res.body.data.id;
        });

        it('should return specific job application', async () => {
            const res = await request(app)
                .get(`/api/v1/job-applications/${jobId}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toEqual(200);
            expect(res.body.data.id).toEqual(jobId);
        });

        it('should return 404 for non-existent job', async () => {
            const fakeId = new mongoose.Types.ObjectId();
            const res = await request(app)
                .get(`/api/v1/job-applications/${fakeId}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toEqual(404);
        });

        it('should not return another user\'s job application', async () => {
            const otherUser = {
                email: 'other2@example.com',
                password: 'Password123!',
                displayName: 'Other User 2',
                confirmPassword: 'Password123!',
                passwordKeySalt: 'dummy-salt',
                encryptedAESKey: 'dummy-encrypted-key'
            };
            const otherRes = await request(app).post('/api/v1/auth/signup').send(otherUser);
            const otherToken = otherRes.body.token;

            const res = await request(app)
                .get(`/api/v1/job-applications/${jobId}`)
                .set('Authorization', `Bearer ${otherToken}`);

            expect(res.statusCode).toEqual(404);
        });
    });

    describe('PUT /api/v1/job-applications/:id', () => {
        beforeEach(async () => {
            const newJob = { company: 'Test Corp Update', role: 'Dev', location: 'Remote', status: 'Applied', interviewStage: 'Screening' };
            const res = await request(app).post('/api/v1/job-applications').set('Authorization', `Bearer ${token}`).send(newJob);
            jobId = res.body.data.id;
        });

        it('should update job application', async () => {
            const updateData = { status: 'Interviewing', interviewStage: 'Technical' };
            const res = await request(app)
                .patch(`/api/v1/job-applications/${jobId}`)
                .set('Authorization', `Bearer ${token}`)
                .send(updateData);

            expect(res.statusCode).toEqual(200);
            expect(res.body.data.status).toEqual('Interviewing');
            expect(res.body.data.interviewStage).toEqual('Technical');
        });

        it('should return 404 for non-existent job application', async () => {
            const fakeId = new mongoose.Types.ObjectId();
            const res = await request(app)
                .patch(`/api/v1/job-applications/${fakeId}`)
                .set('Authorization', `Bearer ${token}`)
                .send({ status: 'Interviewing' });

            expect(res.statusCode).toEqual(404);
        });

        it('not update another user\'s job application', async () => {
            const otherUser = {
                email: 'other@example.com',
                password: 'Password123!',
                displayName: 'Other User',
                confirmPassword: 'Password123!',
                passwordKeySalt: 'dummy-salt',
                encryptedAESKey: 'dummy-encrypted-key'
            };
            const otherRes = await request(app).post('/api/v1/auth/signup').send(otherUser);
            const otherToken = otherRes.body.token;

            const res = await request(app)
                .patch(`/api/v1/job-applications/${jobId}`)
                .set('Authorization', `Bearer ${otherToken}`)
                .send({ status: 'Rejected' });

            expect(res.statusCode).toEqual(404);
        });
    });

    describe('DELETE /api/v1/job-applications/:id', () => {
        beforeEach(async () => {
            const newJob = { company: 'Test Corp Delete', role: 'Dev', location: 'Remote', status: 'Applied', interviewStage: 'Screening' };
            const res = await request(app).post('/api/v1/job-applications').set('Authorization', `Bearer ${token}`).send(newJob);
            jobId = res.body.data.id;
        });

        it('should delete job application', async () => {
            const res = await request(app)
                .delete(`/api/v1/job-applications/${jobId}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toEqual(204);

            const getRes = await request(app)
                .get(`/api/v1/job-applications/${jobId}`)
                .set('Authorization', `Bearer ${token}`);
            expect(getRes.statusCode).toEqual(404);
        });
    });

    describe('GET /api/v1/job-applications/stats', () => {
        it('should return job application statistics', async () => {
            const jobs = [
                { company: 'Company A', role: 'Role A', status: 'Applied', location: 'Remote', interviewStage: 'Screening' },
                { company: 'Company B', role: 'Role B', status: 'Interviewing', location: 'Remote', interviewStage: 'Technical' },
                { company: 'Company C', role: 'Role C', status: 'Applied', location: 'Remote', interviewStage: 'Screening' }
            ];

            for (const job of jobs) {
                await request(app)
                    .post('/api/v1/job-applications')
                    .set('Authorization', `Bearer ${token}`)
                    .send(job);
            }

            const res = await request(app)
                .get('/api/v1/job-applications/stats')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toEqual(200);
            expect(res.body.data).toHaveProperty('total', 3);
            expect(res.body.data).toHaveProperty('Applied', 2);
            expect(res.body.data).toHaveProperty('Interviewing', 1);
            expect(res.body.data).toHaveProperty('Offer', 0);
            expect(res.body.data).toHaveProperty('Rejected', 0);
        });

        it('returns status counts scoped to the date range, independent of status query filters', async () => {
            const jobs = [
                { company: 'In Applied', status: 'Applied', appliedOn: '2025-02-01T00:00:00.000Z' },
                { company: 'In Interviewing', status: 'Interviewing', appliedOn: '2025-02-02T00:00:00.000Z' },
                { company: 'In Offer', status: 'Offer', appliedOn: '2025-02-03T00:00:00.000Z' },
                { company: 'In Rejected', status: 'Rejected', appliedOn: '2025-02-04T23:59:59.999Z' },
                { company: 'Outside Applied', status: 'Applied', appliedOn: '2025-02-05T00:00:00.000Z' },
            ];
            for (const job of jobs) {
                await request(app)
                    .post('/api/v1/job-applications')
                    .set('Authorization', `Bearer ${token}`)
                    .send({ ...job, role: 'Developer', location: 'Remote' });
            }

            const res = await request(app)
                .get('/api/v1/job-applications/stats')
                .query({
                    startDate: '2025-02-01',
                    endDate: '2025-02-04',
                    status: 'Rejected',
                })
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data).toEqual({
                total: 4,
                Applied: 1,
                Interviewing: 1,
                Offer: 1,
                Rejected: 1,
            });
        });

        it('returns all zeroes for an empty date range', async () => {
            const res = await request(app)
                .get('/api/v1/job-applications/stats')
                .query({ startDate: '2099-01-01', endDate: '2099-01-31' })
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data).toEqual({
                total: 0,
                Applied: 0,
                Interviewing: 0,
                Offer: 0,
                Rejected: 0,
            });
        });

        it('rejects invalid date formats and inverted date ranges', async () => {
            const invalidDate = await request(app)
                .get('/api/v1/job-applications/stats')
                .query({ startDate: '2025-02-30' })
                .set('Authorization', `Bearer ${token}`);
            const invalidListDate = await request(app)
                .get('/api/v1/job-applications')
                .query({ startDate: 'not-a-date' })
                .set('Authorization', `Bearer ${token}`);
            const invertedRange = await request(app)
                .get('/api/v1/job-applications/stats')
                .query({ startDate: '2025-02-02', endDate: '2025-02-01' })
                .set('Authorization', `Bearer ${token}`);

            expect(invalidDate.statusCode).toBe(400);
            expect(invalidListDate.statusCode).toBe(400);
            expect(invertedRange.statusCode).toBe(400);
        });
    });
});
