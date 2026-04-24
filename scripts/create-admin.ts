/**
 * Create initial admin user for production deployment.
 *
 * Usage:
 *   npx tsx scripts/create-admin.ts --email admin@example.com --password <password> --name "管理者"
 *
 * Requires environment variables:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */
import { createClient } from '@supabase/supabase-js'
import bcryptjs from 'bcryptjs'

function parseArgs(args: string[]) {
  const result: Record<string, string> = {}
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--email' && args[i + 1]) result.email = args[++i]
    else if (args[i] === '--password' && args[i + 1]) result.password = args[++i]
    else if (args[i] === '--name' && args[i + 1]) result.name = args[++i]
    else if (args[i] === '--role' && args[i + 1]) result.role = args[++i]
  }
  return result
}

async function main() {
  const args = parseArgs(process.argv.slice(2))

  if (!args.email || !args.password || !args.name) {
    console.error('Usage: npx tsx scripts/create-admin.ts --email <email> --password <password> --name <name> [--role super_admin|operator]')
    process.exit(1)
  }

  const role = args.role || 'super_admin'
  if (role !== 'super_admin' && role !== 'operator') {
    console.error('Error: --role must be "super_admin" or "operator"')
    process.exit(1)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey)
  const passwordHash = bcryptjs.hashSync(args.password, 12)

  const { data, error } = await supabase
    .from('admin_users')
    .insert({
      email: args.email.toLowerCase(),
      password_hash: passwordHash,
      display_name: args.name,
      role,
    })
    .select('id, email, display_name, role')
    .single()

  if (error) {
    console.error('Failed to create admin user:', error.message)
    process.exit(1)
  }

  console.log('Admin user created successfully:')
  console.log(`  ID: ${data.id}`)
  console.log(`  Email: ${data.email}`)
  console.log(`  Name: ${data.display_name}`)
  console.log(`  Role: ${data.role}`)
}

main()
