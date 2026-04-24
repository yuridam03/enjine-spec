import { cleanupRegisteredTestData, clearTestDataRegistry } from './helpers/db'
import { loadE2EEnv } from './env'

export default async function globalTeardown(): Promise<void> {
  loadE2EEnv()
  await cleanupRegisteredTestData()
  clearTestDataRegistry()
}
