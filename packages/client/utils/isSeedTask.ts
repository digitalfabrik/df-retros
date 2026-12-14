export const SEED_TASK_TEXT = `This is a task card. They can be created here, in a meeting, or via an integration`
export const SEED_INTEGRATIONS_TASK_TEXT = `Retrofabrik supports integrations for Jira, GitHub, GitLab, Slack and Mattermost. Connect your tools in Settings > Integrations.`
// seed tasks created before the rename still carry the old product name
const LEGACY_SEED_INTEGRATIONS_TASK_TEXT = SEED_INTEGRATIONS_TASK_TEXT.replace(
  'Retrofabrik',
  'Parabol'
)

const isSeedTask = ({plaintextContent}: {readonly plaintextContent: string}) =>
  plaintextContent === SEED_TASK_TEXT ||
  plaintextContent === SEED_INTEGRATIONS_TASK_TEXT ||
  plaintextContent === LEGACY_SEED_INTEGRATIONS_TASK_TEXT

export default isSeedTask
