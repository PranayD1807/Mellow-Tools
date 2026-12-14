
import request from 'supertest';
import app from '../app.js';


describe('Bookmark Endpoints', () => {
    const testUser = {
        email: 'bookmarktest@example.com',
        password: 'Password123!',
        displayName: 'Bookmark Test User',
        confirmPassword: 'Password123!',
        passwordKeySalt: 'dummy-salt',
        encryptedAESKey: 'dummy-encrypted-key'
    };

    let token;
    let bookmarkId;

    beforeEach(async () => {
        const res = await request(app).post('/api/v1/auth/signup').send(testUser);
        token = res.body.token;
    });

    describe('POST /api/v1/bookmarks', () => {
        it('should create a new bookmark', async () => {
            const newBookmark = {
                label: 'My Bookmark',
                url: 'https://example.com'
            };

            const res = await request(app)
                .post('/api/v1/bookmarks')
                .set('Authorization', `Bearer ${token}`)
                .send(newBookmark);

            expect(res.statusCode).toEqual(201);
            bookmarkId = res.body.data.id;
        });
    });

    describe('GET /api/v1/bookmarks', () => {
        beforeEach(async () => {
            const b1 = { label: 'Google', url: 'https://google.com' };
            const b2 = { label: 'Yahoo', url: 'https://yahoo.com' };
            await request(app).post('/api/v1/bookmarks').set('Authorization', `Bearer ${token}`).send(b1);
            await request(app).post('/api/v1/bookmarks').set('Authorization', `Bearer ${token}`).send(b2);
        });

        it('should return all bookmarks', async () => {
            const res = await request(app)
                .get('/api/v1/bookmarks')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toEqual(200);
            expect(res.body.data.length).toBeGreaterThanOrEqual(2);
        });

        it('should filter bookmarks by search param', async () => {
            const res = await request(app)
                .get('/api/v1/bookmarks?search=Google')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toEqual(200);
            expect(res.body.data.length).toBeGreaterThanOrEqual(1);
            expect(res.body.data[0].label).toContain('Google');
        });
    });

    describe('GET /api/v1/bookmarks/:id', () => {
        beforeEach(async () => {
            const newBookmark = { label: 'Get Me', url: 'https://get.com' };
            const res = await request(app).post('/api/v1/bookmarks').set('Authorization', `Bearer ${token}`).send(newBookmark);
            bookmarkId = res.body.data.id;
        });

        it('should return specific bookmark', async () => {
            const res = await request(app)
                .get(`/api/v1/bookmarks/${bookmarkId}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toEqual(200);
            expect(res.body.data.id).toEqual(bookmarkId);
        });
    });

    describe('PUT /api/v1/bookmarks/:id', () => {
        beforeEach(async () => {
            const newBookmark = { label: 'Update Me', url: 'https://update.com' };
            const res = await request(app).post('/api/v1/bookmarks').set('Authorization', `Bearer ${token}`).send(newBookmark);
            bookmarkId = res.body.data.id;
        });

        it('should update bookmark', async () => {
            const res = await request(app)
                .patch(`/api/v1/bookmarks/${bookmarkId}`)
                .set('Authorization', `Bearer ${token}`)
                .send({ label: 'Updated Label' });

            expect(res.statusCode).toEqual(200);
            expect(res.body.data.label).toEqual('Updated Label');
        });
    });

    describe('DELETE /api/v1/bookmarks/:id', () => {
        beforeEach(async () => {
            const newBookmark = { label: 'Bookmark to Delete', url: 'https://deleteme.com' };
            const res = await request(app).post('/api/v1/bookmarks').set('Authorization', `Bearer ${token}`).send(newBookmark);
            bookmarkId = res.body.data.id;
        });

        it('should delete bookmark', async () => {
            const res = await request(app)
                .delete(`/api/v1/bookmarks/${bookmarkId}`)
                .set('Authorization', `Bearer ${token}`);

            expect([200, 204]).toContain(res.statusCode);
        });
    });

    describe('Tag Endpoints (/api/v1/tags)', () => {
        it('should create, list, update, and delete tags', async () => {
            const createRes = await request(app)
                .post('/api/v1/tags')
                .set('Authorization', `Bearer ${token}`)
                .send({ name: 'Study', color: '#38a169' });

            expect(createRes.statusCode).toEqual(201);
            expect(createRes.body.data).toHaveProperty('name', 'Study');
            expect(createRes.body.data).toHaveProperty('color', '#38a169');
            const tagId = createRes.body.data.id;

            const listRes = await request(app)
                .get('/api/v1/tags')
                .set('Authorization', `Bearer ${token}`);
            expect(listRes.statusCode).toEqual(200);
            expect(listRes.body.data.length).toEqual(1);

            const updateRes = await request(app)
                .patch(`/api/v1/tags/${tagId}`)
                .set('Authorization', `Bearer ${token}`)
                .send({ name: 'Research', color: '#805ad5' });
            expect(updateRes.statusCode).toEqual(200);
            expect(updateRes.body.data).toHaveProperty('name', 'Research');
            expect(updateRes.body.data).toHaveProperty('color', '#805ad5');

            const deleteRes = await request(app)
                .delete(`/api/v1/tags/${tagId}`)
                .set('Authorization', `Bearer ${token}`);
            expect(deleteRes.statusCode).toEqual(204);
        });

        it('should enforce user isolation for tags', async () => {
            const tagRes = await request(app)
                .post('/api/v1/tags')
                .set('Authorization', `Bearer ${token}`)
                .send({ name: 'PrivateTag' });
            const tagId = tagRes.body.data.id;

            const otherUserRes = await request(app).post('/api/v1/auth/signup').send({
                email: 'otherbookmarkuser@example.com',
                password: 'Password123!',
                displayName: 'Other Bookmark User',
                confirmPassword: 'Password123!',
                passwordKeySalt: 'dummy-salt-2',
                encryptedAESKey: 'dummy-encrypted-key-2'
            });
            const otherToken = otherUserRes.body.token;

            const getRes = await request(app)
                .get(`/api/v1/tags/${tagId}`)
                .set('Authorization', `Bearer ${otherToken}`);
            expect(getRes.statusCode).toEqual(404);

            const assignRes = await request(app)
                .post('/api/v1/bookmarks')
                .set('Authorization', `Bearer ${otherToken}`)
                .send({ label: 'Test', url: 'https://test.com', tags: [tagId] });
            expect(assignRes.statusCode).toEqual(400);
        });

        it('should assign tags, filter bookmarks by tags[in], and clean up on tag deletion', async () => {
            const t1 = await request(app)
                .post('/api/v1/tags')
                .set('Authorization', `Bearer ${token}`)
                .send({ name: 'Work' });
            const t2 = await request(app)
                .post('/api/v1/tags')
                .set('Authorization', `Bearer ${token}`)
                .send({ name: 'Fun' });
            const tag1Id = t1.body.data.id;
            const tag2Id = t2.body.data.id;

            const b1 = await request(app)
                .post('/api/v1/bookmarks')
                .set('Authorization', `Bearer ${token}`)
                .send({ label: 'Docs', url: 'https://docs.example.com', tags: [tag1Id] });
            expect(b1.statusCode).toEqual(201);
            expect(b1.body.data.tags).toEqual([tag1Id]);

            const b2 = await request(app)
                .post('/api/v1/bookmarks')
                .set('Authorization', `Bearer ${token}`)
                .send({ label: 'Games', url: 'https://games.example.com', tags: [tag2Id] });
            expect(b2.statusCode).toEqual(201);

            const filterRes = await request(app)
                .get(`/api/v1/bookmarks?tags[in]=${tag1Id}`)
                .set('Authorization', `Bearer ${token}`);
            expect(filterRes.statusCode).toEqual(200);
            expect(filterRes.body.data.length).toEqual(1);
            expect(filterRes.body.data[0].label).toEqual('Docs');

            // Deleting tag1 should remove it from b1
            await request(app)
                .delete(`/api/v1/tags/${tag1Id}`)
                .set('Authorization', `Bearer ${token}`);

            const b1After = await request(app)
                .get(`/api/v1/bookmarks/${b1.body.data.id}`)
                .set('Authorization', `Bearer ${token}`);
            expect(b1After.statusCode).toEqual(200);
            expect(b1After.body.data.tags).toEqual([]);
        });
    });
});
