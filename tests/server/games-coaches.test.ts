import { describe, expect, it } from "vitest";
import { prisma } from "../../server/db.js";
import { outbox } from "../../server/lib/mailer.js";
import { dateAhead, makeVenue } from "./fixtures.js";
import { agent, signUp } from "./helpers.js";

const game = (overrides: Record<string, unknown> = {}) => ({
  title: "Sunday morning doubles",
  sportSlug: "badminton",
  description: "Friendly games, bring your own racquet.",
  addressText: "Community hall, Baner Road",
  city: "Pune",
  date: dateAhead(3),
  startTime: "07:00",
  durationMinutes: 90,
  maxPlayers: 4,
  skillLevel: "INTERMEDIATE",
  feeRupees: 150,
  ...overrides,
});

describe("games", () => {
  it("hosts a game, lists it, and shows short names only", async () => {
    const { agent: host } = await signUp(agent(), { name: "Meera Joshi" });
    const res = await host.post("/api/games").send(game()).expect(201);
    expect(res.body.game).toMatchObject({ title: "Sunday morning doubles", playerCount: 1, isHost: true, joined: true, feePaise: 15000, city: "Pune", status: "OPEN" });
    const end = new Date(res.body.game.endsAt).getTime() - new Date(res.body.game.startsAt).getTime();
    expect(end).toBe(90 * 60000);

    const list = await agent().get("/api/games?city=pune&sport=badminton").expect(200);
    expect(list.body.total).toBe(1);
    expect(list.body.games[0].hostName).toBe("Meera J.");
    expect(JSON.stringify(list.body)).not.toContain("Joshi");
    expect((await agent().get("/api/games?city=Mumbai").expect(200)).body.total).toBe(0);
    expect((await agent().get("/api/games?skill=BEGINNER").expect(200)).body.total).toBe(0);
    expect((await agent().get("/api/games?skill=INTERMEDIATE").expect(200)).body.total).toBe(1);
  });

  it("uses the venue's address when a venue is chosen, and only approved venues", async () => {
    const { user: owner } = await signUp(agent(), { role: "OWNER" });
    const { venue } = await makeVenue(owner.id);
    const draft = await makeVenue(owner.id, { status: "DRAFT" });
    const { agent: host } = await signUp();
    const res = await host.post("/api/games").send(game({ venueId: venue.id, addressText: "", city: "" })).expect(201);
    expect(res.body.game).toMatchObject({ place: "Test Arena, 1 Test Road", city: "Pune", venue: { slug: venue.slug } });
    await host.post("/api/games").send(game({ venueId: draft.venue.id })).expect(400);
  });

  it("validates input and timing", async () => {
    const { agent: host } = await signUp();
    for (const bad of [
      { title: "Hi" },
      { sportSlug: "chess" },
      { maxPlayers: 1 },
      { maxPlayers: 51 },
      { durationMinutes: 45 },
      { addressText: "", city: "" },
      { date: dateAhead(-1) },
      { date: dateAhead(90) },
      { date: "2027-02-30" },
      { startTime: "25:00" },
      { feeRupees: -5 },
    ]) {
      await host.post("/api/games").send(game(bad)).expect(400);
    }
    await agent().post("/api/games").send(game()).expect(401);
  });

  it("join and leave keep the count right, and the last spot goes to one person only", async () => {
    const { agent: host } = await signUp();
    const id = (await host.post("/api/games").send(game({ maxPlayers: 2 })).expect(201)).body.game.id;
    const players = await Promise.all(Array.from({ length: 6 }, () => signUp()));
    const results = await Promise.all(players.map((p) => p.agent.post(`/api/games/${id}/join`).send({})));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 400)).toHaveLength(5);
    const winner = players[results.findIndex((r) => r.status === 200)]!;
    let g = (await winner.agent.get(`/api/games/${id}`).expect(200)).body.game;
    expect(g).toMatchObject({ playerCount: 2, status: "FULL", joined: true });

    await winner.agent.post(`/api/games/${id}/join`).send({}).expect(400);
    g = (await winner.agent.post(`/api/games/${id}/leave`).send({}).expect(200)).body.game;
    expect(g).toMatchObject({ playerCount: 1, status: "OPEN", joined: false });
    await winner.agent.post(`/api/games/${id}/leave`).send({}).expect(400);
    await host.post(`/api/games/${id}/leave`).send({}).expect(400);
  });

  it("shares the host's phone only with joined players", async () => {
    const { agent: host } = await signUp();
    await host.patch("/api/auth/me").send({ name: "Host Person", phone: "9876543210" }).expect(200);
    const id = (await host.post("/api/games").send(game()).expect(201)).body.game.id;
    const { agent: p } = await signUp();
    expect((await p.get(`/api/games/${id}`).expect(200)).body.game.hostPhone).toBeNull();
    expect((await p.post(`/api/games/${id}/join`).send({}).expect(200)).body.game.hostPhone).toBe("+919876543210");
    expect((await agent().get(`/api/games/${id}`).expect(200)).body.game.hostPhone).toBeNull();
  });

  it("only the host can cancel; players are emailed and the game disappears from the list", async () => {
    const { agent: host } = await signUp();
    const id = (await host.post("/api/games").send(game()).expect(201)).body.game.id;
    const { agent: p, user } = await signUp();
    await p.post(`/api/games/${id}/join`).send({}).expect(200);
    await p.post(`/api/games/${id}/cancel`).send({}).expect(403);
    outbox.length = 0;
    expect((await host.post(`/api/games/${id}/cancel`).send({}).expect(200)).body.game.status).toBe("CANCELLED");
    expect(outbox.map((m) => m.to)).toEqual([user.email]);
    expect((await agent().get("/api/games").expect(200)).body.total).toBe(0);
    await p.post(`/api/games/${id}/join`).send({}).expect(400);
    await host.post(`/api/games/${id}/cancel`).send({}).expect(400);
  });

  it("lists my games, hosted and joined", async () => {
    const { agent: host } = await signUp();
    const id = (await host.post("/api/games").send(game()).expect(201)).body.game.id;
    const { agent: p } = await signUp();
    expect((await p.get("/api/games/mine").expect(200)).body.games).toHaveLength(0);
    await p.post(`/api/games/${id}/join`).send({}).expect(200);
    expect((await p.get("/api/games/mine").expect(200)).body.games[0]).toMatchObject({ id, isHost: false });
    expect((await host.get("/api/games/mine").expect(200)).body.games[0]).toMatchObject({ id, isHost: true });
  });

  it("returns 404 for unknown games", async () => {
    await agent().get("/api/games/nope").expect(404);
    const { agent: p } = await signUp();
    await p.post("/api/games/nope/join").send({}).expect(404);
  });
});

const profile = (overrides: Record<string, unknown> = {}) => ({
  headline: "Certified badminton coach for juniors",
  bio: "I have coached district-level juniors for eight years and focus on footwork and fundamentals.",
  sports: ["badminton"],
  city: "Pune",
  hourlyRate: 800,
  experienceYears: 8,
  certifications: ["Level 1 coaching certificate"],
  photoUrl: "",
  ...overrides,
});

async function approvedCoach() {
  const c = await signUp(agent(), { name: "Kiran Patil" });
  await c.agent.put("/api/coaches/me/profile").send(profile()).expect(200);
  await prisma.trainer.update({ where: { userId: c.user.id }, data: { approved: true } });
  const slug = (await c.agent.get("/api/coaches/me/profile").expect(200)).body.profile.slug as string;
  return { ...c, slug };
}

describe("coaches", () => {
  it("new profiles stay hidden until approved", async () => {
    const { agent: c } = await signUp(agent(), { name: "Kiran Patil" });
    expect((await c.put("/api/coaches/me/profile").send(profile()).expect(200)).body.created).toBe(true);
    const me = (await c.get("/api/coaches/me/profile").expect(200)).body.profile;
    expect(me).toMatchObject({ approved: false, hourlyRatePaise: 80000, slug: "kiran-patil-pune" });
    expect((await agent().get("/api/coaches").expect(200)).body.total).toBe(0);
    await agent().get(`/api/coaches/${me.slug}`).expect(404);
    expect((await c.get(`/api/coaches/${me.slug}`).expect(200)).body).toMatchObject({ approved: false, coach: { isSelf: true } });

    await prisma.trainer.updateMany({ data: { approved: true } });
    const list = await agent().get("/api/coaches?city=Pune&sport=badminton").expect(200);
    expect(list.body.coaches[0]).toMatchObject({ name: "Kiran Patil", sports: [{ slug: "badminton", name: "Badminton" }] });
    expect((await agent().get("/api/coaches?sport=tennis").expect(200)).body.total).toBe(0);
  });

  it("validates the profile", async () => {
    const { agent: c } = await signUp();
    for (const bad of [{ headline: "Coach" }, { bio: "Too short" }, { sports: [] }, { sports: ["chess"] }, { hourlyRate: -1 }, { photoUrl: "http://x.com/a.jpg" }, { experienceYears: 2.5 }]) {
      await c.put("/api/coaches/me/profile").send(profile(bad)).expect(400);
    }
  });

  it("request flow: send, coach accepts, contact details are shared", async () => {
    const coach = await approvedCoach();
    await coach.agent.patch("/api/auth/me").send({ name: "Kiran Patil", phone: "9123456780" }).expect(200);
    const { agent: p, user } = await signUp(agent(), { name: "Rohan Mehta" });
    outbox.length = 0;
    const sent = await p.post(`/api/coaches/${coach.slug}/requests`).send({ message: "My son is 12 and wants to start badminton on weekends." }).expect(201);
    expect(outbox.map((m) => m.to)).toEqual([coach.user.email]);
    expect(sent.body.request.coach.email).toBeNull();
    await p.post(`/api/coaches/${coach.slug}/requests`).send({ message: "Sending this one more time just in case." }).expect(400);

    const inbox = await coach.agent.get("/api/coaches/me/requests").expect(200);
    expect(inbox.body.requests[0].player).toEqual({ name: "Rohan M.", email: null, phone: null });

    const id = sent.body.request.id;
    await p.patch(`/api/coaches/requests/${id}`).send({ status: "ACCEPTED" }).expect(400);
    const acc = await coach.agent.patch(`/api/coaches/requests/${id}`).send({ status: "ACCEPTED" }).expect(200);
    expect(acc.body.request.player).toMatchObject({ name: "Rohan Mehta", email: user.email });
    const mine = await p.get("/api/coaches/me/sent").expect(200);
    expect(mine.body.requests[0]).toMatchObject({ status: "ACCEPTED", coach: { email: coach.user.email, phone: "+919123456780" } });
    await coach.agent.patch(`/api/coaches/requests/${id}`).send({ status: "DECLINED" }).expect(400);
  });

  it("players can cancel pending requests; strangers can't touch them", async () => {
    const coach = await approvedCoach();
    const { agent: p } = await signUp();
    const id = (await p.post(`/api/coaches/${coach.slug}/requests`).send({ message: "Looking for weekday evening sessions please." }).expect(201)).body.request.id;
    const { agent: stranger } = await signUp();
    await stranger.patch(`/api/coaches/requests/${id}`).send({ status: "CANCELLED" }).expect(404);
    await coach.agent.patch(`/api/coaches/requests/${id}`).send({ status: "CANCELLED" }).expect(400);
    expect((await p.patch(`/api/coaches/requests/${id}`).send({ status: "CANCELLED" }).expect(200)).body.request.status).toBe("CANCELLED");
  });

  it("refuses requests to yourself, to hidden coaches, short messages and past times", async () => {
    const coach = await approvedCoach();
    await coach.agent.post(`/api/coaches/${coach.slug}/requests`).send({ message: "Requesting a session with myself here." }).expect(400);
    const { agent: p } = await signUp();
    await p.post(`/api/coaches/${coach.slug}/requests`).send({ message: "Hi" }).expect(400);
    await p.post(`/api/coaches/${coach.slug}/requests`).send({ message: "Please coach me on weekends at your venue.", preferredAt: "2020-01-01T10:00:00+05:30" }).expect(400);
    await prisma.trainer.updateMany({ data: { approved: false } });
    await p.post(`/api/coaches/${coach.slug}/requests`).send({ message: "Please coach me on weekends at your venue." }).expect(404);
    await agent().post(`/api/coaches/${coach.slug}/requests`).send({ message: "Please coach me on weekends at your venue." }).expect(401);
  });
});
