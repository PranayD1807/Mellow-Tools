import request from 'supertest';
import app from '../app.js';

describe('Universal Tag Endpoints (/api/v1/tags)', () => {
    const testUser = {
        email: 'tagtest@example.com',
        password: 'Password123!',
        displayName: 'Tag Test User',
        confirmPassword: 'Password123!',
        passwordKeySalt: 'dummy-salt',
        encryptedAESKey: 'dummy-encrypted-key',
    };

    let token;

    beforeEach(async () => {
        const res = await request(app).post('/api/v1/auth/signup').send(testUser);
        token = res.body.token;
    });

    it('should bulk update tags owned by the user', async () => {
        const t1 = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'TagOne', color: '#3182ce' });
        const tagId = t1.body.data.id;

        const bulkRes = await request(app)
            .patch('/api/v1/tags/bulk-update')
            .set('Authorization', `Bearer ${token}`)
            .send({
                updates: [{ id: tagId, data: { name: 'TagOneUpdated', color: '#38a169' } }],
            });

        expect(bulkRes.statusCode).toEqual(200);

        const getRes = await request(app)
            .get(`/api/v1/tags/${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(getRes.statusCode).toEqual(200);
        expect(getRes.body.data.name).toEqual('TagOneUpdated');
    });

    it('should reject invalid tag IDs and non-array tags on bookmark/note/template', async () => {
        const invalidArrayRes = await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Note', text: 'Content', tags: 'not-an-array' });
        expect(invalidArrayRes.statusCode).toEqual(400);

        const invalidIdRes = await request(app)
            .post('/api/v1/text-templates')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Tpl', content: 'Hello', placeholders: [], tags: ['invalid-id'] });
        expect(invalidIdRes.statusCode).toEqual(400);
    });

    it('should assign tags to notes and templates, filter by tags[in], and clean up on tag deletion', async () => {
        const tagRes = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'SharedTag', color: '#805ad5' });
        const tagId = tagRes.body.data.id;

        const noteRes = await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Tagged Note', text: 'Note body', tags: [tagId] });
        expect(noteRes.statusCode).toEqual(201);
        expect(noteRes.body.data.tags).toEqual([tagId]);

        const tplRes = await request(app)
            .post('/api/v1/text-templates')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Tagged Tpl', content: 'Hello', placeholders: [], tags: [tagId] });
        expect(tplRes.statusCode).toEqual(201);
        expect(tplRes.body.data.tags).toEqual([tagId]);

        const noteFilterRes = await request(app)
            .get(`/api/v1/notes?tags[in]=${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(noteFilterRes.statusCode).toEqual(200);
        expect(noteFilterRes.body.data.length).toEqual(1);

        const tplFilterRes = await request(app)
            .get(`/api/v1/text-templates?tags[in]=${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(tplFilterRes.statusCode).toEqual(200);
        expect(tplFilterRes.body.data.length).toEqual(1);

        // Delete the tag and verify it is pulled from both Note and TextTemplate
        const delRes = await request(app)
            .delete(`/api/v1/tags/${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(delRes.statusCode).toEqual(204);

        const noteAfter = await request(app)
            .get(`/api/v1/notes/${noteRes.body.data.id}`)
            .set('Authorization', `Bearer ${token}`);
        expect(noteAfter.body.data.tags).toEqual([]);

        const tplAfter = await request(app)
            .get(`/api/v1/text-templates/${tplRes.body.data.id}`)
            .set('Authorization', `Bearer ${token}`);
        expect(tplAfter.body.data.tags).toEqual([]);
    });
});
