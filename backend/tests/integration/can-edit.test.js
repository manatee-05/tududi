const request = require('supertest');
const app = require('../../app');
const { Area, Goal, Project, Permission } = require('../../models');
const { createTestUser } = require('../helpers/testUtils');

// can_edit tells the web app whether to offer the Add buttons
describe('can_edit on areas, goals and projects', () => {
    let owner, viewer, agents, items;

    const login = async (user) => {
        const agent = request.agent(app);
        await agent
            .post('/api/login')
            .send({ email: user.email, password: 'password123' });
        return agent;
    };

    const canEdit = async (agent) => {
        const areas = await agent.get('/api/areas');
        const goal = await agent.get(`/api/goals/${items.goal.uid}`);
        const project = await agent.get(`/api/project/${items.project.uid}`);
        return [
            areas.body.find((a) => a.uid === items.area.uid).can_edit,
            goal.body.goal.can_edit,
            project.body.can_edit,
        ];
    };

    const share = async (access_level) => {
        for (const [resource_type, item] of Object.entries(items)) {
            await Permission.create({
                user_id: viewer.id,
                resource_type,
                resource_uid: item.uid,
                access_level,
                propagation: 'direct',
                status: 'accepted',
                granted_by_user_id: owner.id,
            });
        }
    };

    beforeEach(async () => {
        const stamp = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
        owner = await createTestUser({ email: `owner_${stamp}@test.com` });
        viewer = await createTestUser({ email: `viewer_${stamp}@test.com` });
        agents = {
            owner: await login(owner),
            viewer: await login(viewer),
        };
        items = {
            area: await Area.create({ name: 'Home', user_id: owner.id }),
            goal: await Goal.create({
                title: 'Run a race',
                horizon: 'season',
                status: 'active',
                user_id: owner.id,
            }),
            project: await Project.create({
                name: 'Shed',
                user_id: owner.id,
            }),
        };
    });

    it('is true for the owner', async () => {
        expect(await canEdit(agents.owner)).toEqual([true, true, true]);
    });

    it('is false for someone who can only view them', async () => {
        await share('ro');
        expect(await canEdit(agents.viewer)).toEqual([false, false, false]);
    });

    it('is true for someone who can edit them', async () => {
        await share('rw');
        expect(await canEdit(agents.viewer)).toEqual([true, true, true]);
    });
});
