import request from "supertest";
import mongoose from "mongoose";
import app from "../app.js";

describe("Diary Endpoints (/api/v1/diary)", () => {
    const testUser = {
        email: "diarytest@example.com",
        password: "Password123!",
        displayName: "Diary Test User",
        confirmPassword: "Password123!",
        passwordKeySalt: "dummy-salt",
        encryptedAESKey: "dummy-encrypted-key",
    };

    const otherUser = {
        email: "diaryother@example.com",
        password: "Password123!",
        displayName: "Other User",
        confirmPassword: "Password123!",
        passwordKeySalt: "dummy-salt-2",
        encryptedAESKey: "dummy-encrypted-key-2",
    };

    let token;
    let otherToken;

    beforeEach(async () => {
        const res = await request(app).post("/api/v1/auth/signup").send(testUser);
        token = res.body.token;

        const otherRes = await request(app).post("/api/v1/auth/signup").send(otherUser);
        otherToken = otherRes.body.token;
    });

    describe("CRUD & Date Normalization", () => {
        it("should create a diary entry with default UTC midnight entryDate and optional title", async () => {
            const res = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Encrypted content" });

            expect(res.statusCode).toEqual(201);
            expect(res.body.data.content).toEqual("Encrypted content");
            expect(res.body.data.title).toEqual("");
            expect(res.body.data.entryDate).toMatch(/T00:00:00\.000Z$/);
        });

        it("should normalize YYYY-MM-DD and ISO entryDate values to UTC midnight", async () => {
            const res1 = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({
                    title: "Morning",
                    content: "Entry 1",
                    entryDate: "2026-12-16",
                });

            expect(res1.statusCode).toEqual(201);
            expect(res1.body.data.entryDate).toEqual("2026-12-16T00:00:00.000Z");

            const res2 = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({
                    title: "Evening",
                    content: "Entry 2",
                    entryDate: "2026-12-16T18:45:30.000Z",
                });

            expect(res2.statusCode).toEqual(201);
            expect(res2.body.data.entryDate).toEqual("2026-12-16T00:00:00.000Z");
        });

        it("should support multiple entries on the same day", async () => {
            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "First", entryDate: "2026-12-10" });

            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Second", entryDate: "2026-12-10" });

            const listRes = await request(app)
                .get("/api/v1/diary?entryDate=2026-12-10T00:00:00.000Z")
                .set("Authorization", `Bearer ${token}`);

            expect(listRes.statusCode).toEqual(200);
            expect(listRes.body.data).toHaveLength(2);
        });

        it("should reject invalid entryDate on create and update", async () => {
            const badCreate = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Bad date", entryDate: "2026-02-30" });

            expect(badCreate.statusCode).toEqual(400);

            const badIsoCreate = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Bad ISO date", entryDate: "2026-02-30T00:00:00.000Z" });

            expect(badIsoCreate.statusCode).toEqual(400);

            const badLowerIsoCreate = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Bad lowercase ISO", entryDate: "2026-02-30t18:45:30.000z" });

            expect(badLowerIsoCreate.statusCode).toEqual(400);

            const badBoolCreate = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Bad boolean date", entryDate: true });

            expect(badBoolCreate.statusCode).toEqual(400);

            const badShiftYearCreate = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Out of range UTC year", entryDate: "1000-01-01T00:00:00+02:00" });

            expect(badShiftYearCreate.statusCode).toEqual(400);

            const created = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Valid", entryDate: "2026-12-10" });

            const badUpdate = await request(app)
                .patch(`/api/v1/diary/${created.body.data.id}`)
                .set("Authorization", `Bearer ${token}`)
                .send({ entryDate: "not-a-date" });

            expect(badUpdate.statusCode).toEqual(400);
        });

        it("should get, update, and delete a diary entry", async () => {
            const createRes = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ title: "Day 1", content: "Original", entryDate: "2026-12-01" });

            const id = createRes.body.data.id;

            const getRes = await request(app)
                .get(`/api/v1/diary/${id}`)
                .set("Authorization", `Bearer ${token}`);
            expect(getRes.statusCode).toEqual(200);
            expect(getRes.body.data.title).toEqual("Day 1");

            const patchRes = await request(app)
                .patch(`/api/v1/diary/${id}`)
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Updated", entryDate: "2026-12-02", isFavorite: true });
            expect(patchRes.statusCode).toEqual(200);
            expect(patchRes.body.data.content).toEqual("Updated");
            expect(patchRes.body.data.entryDate).toEqual("2026-12-02T00:00:00.000Z");
            expect(patchRes.body.data.isFavorite).toEqual(true);

            const delRes = await request(app)
                .delete(`/api/v1/diary/${id}`)
                .set("Authorization", `Bearer ${token}`);
            expect(delRes.statusCode).toEqual(204);

            const missingRes = await request(app)
                .get(`/api/v1/diary/${id}`)
                .set("Authorization", `Bearer ${token}`);
            expect(missingRes.statusCode).toEqual(404);
        });
    });

    describe("User Isolation", () => {
        it("should isolate diary entries between users", async () => {
            const createRes = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Private entry", entryDate: "2026-12-15" });
            const id = createRes.body.data.id;

            const listOther = await request(app)
                .get("/api/v1/diary")
                .set("Authorization", `Bearer ${otherToken}`);
            expect(listOther.statusCode).toEqual(200);
            expect(listOther.body.data).toHaveLength(0);

            const getOther = await request(app)
                .get(`/api/v1/diary/${id}`)
                .set("Authorization", `Bearer ${otherToken}`);
            expect(getOther.statusCode).toEqual(404);

            const patchOther = await request(app)
                .patch(`/api/v1/diary/${id}`)
                .set("Authorization", `Bearer ${otherToken}`)
                .send({ content: "Hacked" });
            expect(patchOther.statusCode).toEqual(404);

            const delOther = await request(app)
                .delete(`/api/v1/diary/${id}`)
                .set("Authorization", `Bearer ${otherToken}`);
            expect(delOther.statusCode).toEqual(404);
        });
    });

    describe("Existing Tag System Integration & Filtering", () => {
        let tag1Id;
        let tag2Id;
        let otherTagId;

        beforeEach(async () => {
            const t1 = await request(app)
                .post("/api/v1/tags")
                .set("Authorization", `Bearer ${token}`)
                .send({ name: "Gratitude", color: "#38a169" });
            tag1Id = t1.body.data.id;

            const t2 = await request(app)
                .post("/api/v1/tags")
                .set("Authorization", `Bearer ${token}`)
                .send({ name: "Work", color: "#3182ce" });
            tag2Id = t2.body.data.id;

            const tOther = await request(app)
                .post("/api/v1/tags")
                .set("Authorization", `Bearer ${otherToken}`)
                .send({ name: "OtherTag", color: "#e53e3e" });
            otherTagId = tOther.body.data.id;
        });

        it("should reject assigning another user's tag", async () => {
            const res = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Test", tags: [otherTagId] });

            expect(res.statusCode).toEqual(400);
        });

        it("should clean up deleted tag references from diary entries", async () => {
            const entryRes = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Tagged entry", tags: [tag1Id, tag2Id] });

            expect(entryRes.body.data.tags).toEqual([tag1Id, tag2Id]);

            const delTagRes = await request(app)
                .delete(`/api/v1/tags/${tag1Id}`)
                .set("Authorization", `Bearer ${token}`);
            expect(delTagRes.statusCode).toEqual(204);

            const refreshed = await request(app)
                .get(`/api/v1/diary/${entryRes.body.data.id}`)
                .set("Authorization", `Bearer ${token}`);
            expect(refreshed.statusCode).toEqual(200);
            expect(refreshed.body.data.tags).toEqual([tag2Id]);
        });

        it("should filter by tags[in], date range, and sort by entryDate", async () => {
            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Dec 5", entryDate: "2026-12-05", tags: [tag1Id] });

            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Dec 15", entryDate: "2026-12-15", tags: [tag2Id] });

            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Nov 20", entryDate: "2026-11-20", tags: [tag1Id] });

            // Default sort (-entryDate) + tag filter
            const tagRes = await request(app)
                .get(`/api/v1/diary?tags[in]=${tag1Id}`)
                .set("Authorization", `Bearer ${token}`);
            expect(tagRes.statusCode).toEqual(200);
            expect(tagRes.body.data.map((d) => d.content)).toEqual(["Dec 5", "Nov 20"]);

            // Date range + ascending sort
            const rangeRes = await request(app)
                .get("/api/v1/diary?entryDate[gte]=2026-12-01T00:00:00.000Z&entryDate[lte]=2026-12-31T00:00:00.000Z&sort=entryDate")
                .set("Authorization", `Bearer ${token}`);
            expect(rangeRes.statusCode).toEqual(200);
            expect(rangeRes.body.data.map((d) => d.content)).toEqual(["Dec 5", "Dec 15"]);
        });
    });

    describe("GET /api/v1/diary/calendar", () => {
        let tag1Id;
        let tag2Id;

        beforeEach(async () => {
            const t1 = await request(app)
                .post("/api/v1/tags")
                .set("Authorization", `Bearer ${token}`)
                .send({ name: "Mood", color: "#805ad5" });
            tag1Id = t1.body.data.id;

            const t2 = await request(app)
                .post("/api/v1/tags")
                .set("Authorization", `Bearer ${token}`)
                .send({ name: "Health", color: "#38a169" });
            tag2Id = t2.body.data.id;

            // Two entries on Dec 10 with overlapping tags
            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ title: "Secret", content: "Secret 1", entryDate: "2026-12-10", tags: [tag1Id] });

            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ title: "Secret", content: "Secret 2", entryDate: "2026-12-10", tags: [tag1Id, tag2Id] });

            // One entry on Dec 12 with tag2
            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Dec 12", entryDate: "2026-12-12", tags: [tag2Id] });

            // Entry in another month (should not appear in Dec)
            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "Jan 1", entryDate: "2027-01-01", tags: [tag1Id] });

            // Other user's entry in Dec (should not appear)
            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${otherToken}`)
                .send({ content: "Other", entryDate: "2026-12-10" });
        });

        it("should aggregate per-day count and deduplicated tagIds without leaking content", async () => {
            const res = await request(app)
                .get("/api/v1/diary/calendar?year=2026&month=12")
                .set("Authorization", `Bearer ${token}`);

            expect(res.statusCode).toEqual(200);
            expect(res.body.data).toHaveLength(2);

            const dec10 = res.body.data.find((d) => d.date === "2026-12-10");
            expect(dec10.count).toEqual(2);
            expect(dec10.tagIds.sort()).toEqual([tag1Id, tag2Id].sort());
            expect(dec10.title).toBeUndefined();
            expect(dec10.content).toBeUndefined();

            const dec12 = res.body.data.find((d) => d.date === "2026-12-12");
            expect(dec12.count).toEqual(1);
            expect(dec12.tagIds).toEqual([tag2Id]);
        });

        it("should filter calendar summary by tags", async () => {
            const res = await request(app)
                .get(`/api/v1/diary/calendar?year=2026&month=12&tags=${tag1Id}`)
                .set("Authorization", `Bearer ${token}`);

            expect(res.statusCode).toEqual(200);
            expect(res.body.data).toHaveLength(1);
            expect(res.body.data[0].date).toEqual("2026-12-10");
            expect(res.body.data[0].count).toEqual(2);
        });

        it("should return 400 for invalid year, month, or tag ID", async () => {
            const badYear = await request(app)
                .get("/api/v1/diary/calendar?year=abc&month=12")
                .set("Authorization", `Bearer ${token}`);
            expect(badYear.statusCode).toEqual(400);

            const badMonth = await request(app)
                .get("/api/v1/diary/calendar?year=2026&month=13")
                .set("Authorization", `Bearer ${token}`);
            expect(badMonth.statusCode).toEqual(400);

            const badTag = await request(app)
                .get("/api/v1/diary/calendar?year=2026&month=12&tags=not-an-object-id")
                .set("Authorization", `Bearer ${token}`);
            expect(badTag.statusCode).toEqual(400);
        });
    });

    describe("PATCH /api/v1/diary/bulk-update", () => {
        it("should bulk update diary entries and normalize entryDate", async () => {
            const e1 = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ title: "T1", content: "C1", entryDate: "2026-12-01" });
            const e2 = await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ title: "T2", content: "C2", entryDate: "2026-12-02" });

            const res = await request(app)
                .patch("/api/v1/diary/bulk-update")
                .set("Authorization", `Bearer ${token}`)
                .send({
                    updates: [
                        { id: e1.body.data.id, data: { title: "Enc T1", content: "Enc C1", entryDate: "2026-12-03" } },
                        { id: e2.body.data.id, data: { title: "Enc T2", content: "Enc C2" } },
                    ],
                });

            expect(res.statusCode).toEqual(200);
            expect(res.body.data.modifiedCount).toEqual(2);

            const check1 = await request(app)
                .get(`/api/v1/diary/${e1.body.data.id}`)
                .set("Authorization", `Bearer ${token}`);
            expect(check1.body.data.title).toEqual("Enc T1");
            expect(check1.body.data.entryDate).toEqual("2026-12-03T00:00:00.000Z");
        });

        it("should support pre-1970 years consistently in calendar summary", async () => {
            await request(app)
                .post("/api/v1/diary")
                .set("Authorization", `Bearer ${token}`)
                .send({ content: "1969 memory", entryDate: "1969-12-16" });

            const res = await request(app)
                .get("/api/v1/diary/calendar?year=1969&month=12")
                .set("Authorization", `Bearer ${token}`);
            expect(res.statusCode).toEqual(200);
            expect(res.body.data).toHaveLength(1);
            expect(res.body.data[0].date).toEqual("1969-12-16");
        });

        it("should reject invalid entryDate or null content in bulk update", async () => {
            const validId = new mongoose.Types.ObjectId().toHexString();
            const res = await request(app)
                .patch("/api/v1/diary/bulk-update")
                .set("Authorization", `Bearer ${token}`)
                .send({
                    updates: [{ id: validId, data: { entryDate: "invalid-date" } }],
                });

            expect(res.statusCode).toEqual(400);

            const nullContentRes = await request(app)
                .patch("/api/v1/diary/bulk-update")
                .set("Authorization", `Bearer ${token}`)
                .send({
                    updates: [{ id: validId, data: { content: null } }],
                });

            expect(nullContentRes.statusCode).toEqual(400);

            const nullItemRes = await request(app)
                .patch("/api/v1/diary/bulk-update")
                .set("Authorization", `Bearer ${token}`)
                .send({
                    updates: [null],
                });

            expect(nullItemRes.statusCode).toEqual(400);
        });
    });
});
