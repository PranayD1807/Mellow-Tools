import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../app.js';
import noteModel from '../src/models/note.model.js';
import tagModel from '../src/models/tag.model.js';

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

        const otherTagRes = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'OtherTag', color: '#3182ce' });
        const otherTagId = otherTagRes.body.data.id;

        const noteRes = await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Tagged Note', text: 'Note body', tags: [tagId] });
        expect(noteRes.statusCode).toEqual(201);
        expect(noteRes.body.data.tags).toEqual([tagId]);

        await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Other Tagged Note', text: 'Other body', tags: [otherTagId] });

        const tplRes = await request(app)
            .post('/api/v1/text-templates')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Tagged Tpl', content: 'Hello', placeholders: [], tags: [tagId] });
        expect(tplRes.statusCode).toEqual(201);
        expect(tplRes.body.data.tags).toEqual([tagId]);

        await request(app)
            .post('/api/v1/text-templates')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Other Tagged Tpl', content: 'World', placeholders: [], tags: [otherTagId] });

        const noteFilterRes = await request(app)
            .get(`/api/v1/notes?tags[in]=${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(noteFilterRes.statusCode).toEqual(200);
        expect(noteFilterRes.body.data.length).toEqual(1);
        expect(noteFilterRes.body.data[0].id).toEqual(noteRes.body.data.id);

        const tplFilterRes = await request(app)
            .get(`/api/v1/text-templates?tags[in]=${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(tplFilterRes.statusCode).toEqual(200);
        expect(tplFilterRes.body.data.length).toEqual(1);
        expect(tplFilterRes.body.data[0].id).toEqual(tplRes.body.data.id);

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

    it('should not allow user query filter to bypass authenticated user scope on GET /api/v1/tags', async () => {
        await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'User1Tag', color: '#3182ce' });

        const user2Signup = await request(app).post('/api/v1/auth/signup').send({
            email: 'taguser2@example.com',
            password: 'Password123!',
            displayName: 'Tag User 2',
            confirmPassword: 'Password123!',
            passwordKeySalt: 'dummy-salt-2',
            encryptedAESKey: 'dummy-encrypted-key-2',
        });
        const user1Id = (await request(app).get('/api/v1/tags').set('Authorization', `Bearer ${token}`)).body.data[0].user;

        const bypassRes = await request(app)
            .get(`/api/v1/tags?user=${user1Id}`)
            .set('Authorization', `Bearer ${user2Signup.body.token}`);
        expect(bypassRes.statusCode).toEqual(200);
        expect(bypassRes.body.data).toEqual([]);
    });

    it('should reject null or empty tag names in bulkUpdateTags while allowing color-only updates', async () => {
        const t1 = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'ValidName', color: '#3182ce' });
        const tagId = t1.body.data.id;

        const nullNameRes = await request(app)
            .patch('/api/v1/tags/bulk-update')
            .set('Authorization', `Bearer ${token}`)
            .send({ updates: [{ id: tagId, data: { name: null } }] });
        expect(nullNameRes.statusCode).toEqual(400);

        const colorOnlyRes = await request(app)
            .patch('/api/v1/tags/bulk-update')
            .set('Authorization', `Bearer ${token}`)
            .send({ updates: [{ id: tagId, data: { color: '#dd6b20' } }] });
        expect(colorOnlyRes.statusCode).toEqual(200);

        const getRes = await request(app)
            .get(`/api/v1/tags/${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(getRes.body.data.name).toEqual('ValidName');
        expect(getRes.body.data.color).toEqual('#dd6b20');
    });

    it('should validate tag ownership in content bulk-update endpoints while allowing [] and omitted tags', async () => {
        const ownTag = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'OwnTag' });
        const ownTagId = ownTag.body.data.id;

        const otherUser = await request(app).post('/api/v1/auth/signup').send({
            email: 'otherbulk@example.com',
            password: 'Password123!',
            displayName: 'Other Bulk',
            confirmPassword: 'Password123!',
            passwordKeySalt: 'salt-other',
            encryptedAESKey: 'key-other',
        });
        const foreignTag = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${otherUser.body.token}`)
            .send({ name: 'ForeignTag' });
        const foreignTagId = foreignTag.body.data.id;

        const b = await request(app)
            .post('/api/v1/bookmarks')
            .set('Authorization', `Bearer ${token}`)
            .send({ label: 'B1', url: 'https://b1.com', tags: [ownTagId] });
        const n = await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'N1', text: 'body', tags: [ownTagId] });
        const tpl = await request(app)
            .post('/api/v1/text-templates')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'T1', content: 'hi', placeholders: [], tags: [ownTagId] });

        for (const [endpoint, id] of [
            ['/api/v1/bookmarks/bulk-update', b.body.data.id],
            ['/api/v1/notes/bulk-update', n.body.data.id],
            ['/api/v1/text-templates/bulk-update', tpl.body.data.id],
        ]) {
            const badRes = await request(app)
                .patch(endpoint)
                .set('Authorization', `Bearer ${token}`)
                .send({ updates: [{ id, data: { tags: [foreignTagId] } }] });
            expect(badRes.statusCode).toEqual(400);

            const clearRes = await request(app)
                .patch(endpoint)
                .set('Authorization', `Bearer ${token}`)
                .send({ updates: [{ id, data: { tags: [] } }] });
            expect(clearRes.statusCode).toEqual(200);
        }

        const omitTagsRes = await request(app)
            .patch('/api/v1/bookmarks/bulk-update')
            .set('Authorization', `Bearer ${token}`)
            .send({ updates: [{ id: b.body.data.id, data: { label: 'B1 Updated' } }] });
        expect(omitTagsRes.statusCode).toEqual(200);
    });

    it('should allow retrying tag deletion if cleanup fails partway', async () => {
        const tagRes = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'RetryTag' });
        const tagId = tagRes.body.data.id;

        const noteRes = await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Note', text: 'Body', tags: [tagId] });

        const spy = jest.spyOn(noteModel, 'updateMany').mockRejectedValueOnce(new Error('Simulated cleanup failure'));
        const failDel = await request(app)
            .delete(`/api/v1/tags/${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(failDel.statusCode).toEqual(500);
        spy.mockRestore();

        // Tag is hidden from list while deleting
        const listDuringFailure = await request(app)
            .get('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`);
        expect(listDuringFailure.body.data).toEqual([]);

        // Retry succeeds and removes tag references
        const retryDel = await request(app)
            .delete(`/api/v1/tags/${tagId}`)
            .set('Authorization', `Bearer ${token}`);
        expect(retryDel.statusCode).toEqual(204);

        const noteAfter = await request(app)
            .get(`/api/v1/notes/${noteRes.body.data.id}`)
            .set('Authorization', `Bearer ${token}`);
        expect(noteAfter.body.data.tags).toEqual([]);
    });

    it('accepts upper and lower case IDs for the same active tag', async () => {
        const tagRes = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'MixedCase' });
        const tagId = tagRes.body.data.id;
        const tags = [tagId, tagId.toUpperCase()];

        const note = await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Tagged note', text: 'Body', tags });
        expect(note.statusCode).toEqual(201);
        expect(new Set(note.body.data.tags)).toEqual(new Set([tagId]));

        const bulk = await request(app)
            .patch('/api/v1/notes/bulk-update')
            .set('Authorization', `Bearer ${token}`)
            .send({ updates: [{ id: note.body.data.id, data: { tags } }] });
        expect(bulk.statusCode).toEqual(200);
        expect(bulk.body.data.reconciledTags).toBeUndefined();
    });

    it('returns committed content and reconciled tags after concurrent tag deletion', async () => {
        const tagRes = await request(app)
            .post('/api/v1/tags')
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'RacyTag' });
        const tagId = tagRes.body.data.id;

        const existingNote = await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Existing', text: 'Body', tags: [] });
        const existingBookmark = await request(app)
            .post('/api/v1/bookmarks')
            .set('Authorization', `Bearer ${token}`)
            .send({ label: 'Existing BM', url: 'https://example.com', tags: [] });

        // Simulate deleteTag setting isDeleting=true right after pre-check passes
        await tagModel.updateOne({ _id: tagId }, { $set: { isDeleting: true } });

        const countSpy = jest.spyOn(tagModel, 'countDocuments').mockResolvedValueOnce(1);
        const racyCreate = await request(app)
            .post('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Racy Note', text: 'Keep this content', tags: [tagId] });
        expect(racyCreate.statusCode).toEqual(201);
        expect(racyCreate.body.data).toMatchObject({ title: 'Racy Note', tags: [] });
        countSpy.mockRestore();

        const notesListAfterCreate = await request(app)
            .get('/api/v1/notes')
            .set('Authorization', `Bearer ${token}`);
        expect(notesListAfterCreate.body.data).toEqual(expect.arrayContaining([
            expect.objectContaining({ id: racyCreate.body.data.id, tags: [] }),
            expect.objectContaining({ id: existingNote.body.data.id }),
        ]));

        const countSpyUpdate = jest.spyOn(tagModel, 'countDocuments').mockResolvedValueOnce(1);
        const racyUpdate = await request(app)
            .patch(`/api/v1/notes/${existingNote.body.data.id}`)
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Edited Note', tags: [tagId.toUpperCase()] });
        expect(racyUpdate.statusCode).toEqual(200);
        expect(racyUpdate.body.data).toMatchObject({ title: 'Edited Note', tags: [] });
        countSpyUpdate.mockRestore();

        const noteAfterUpdate = await request(app)
            .get(`/api/v1/notes/${existingNote.body.data.id}`)
            .set('Authorization', `Bearer ${token}`);
        expect(noteAfterUpdate.body.data).toMatchObject({ title: 'Edited Note', tags: [] });

        const countSpyBulk = jest.spyOn(tagModel, 'countDocuments').mockResolvedValueOnce(1);
        const racyBulk = await request(app)
            .patch('/api/v1/bookmarks/bulk-update')
            .set('Authorization', `Bearer ${token}`)
            .send({ updates: [{ id: existingBookmark.body.data.id, data: { label: 'Edited Bookmark', tags: [tagId] } }] });
        expect(racyBulk.statusCode).toEqual(200);
        expect(racyBulk.body.data).toEqual({
            matchedCount: 1,
            modifiedCount: 1,
            reconciledTags: [{ id: existingBookmark.body.data.id, tags: [] }],
        });
        countSpyBulk.mockRestore();

        const bmAfterBulk = await request(app)
            .get(`/api/v1/bookmarks/${existingBookmark.body.data.id}`)
            .set('Authorization', `Bearer ${token}`);
        expect(bmAfterBulk.body.data).toMatchObject({ label: 'Edited Bookmark', tags: [] });
    });
});
