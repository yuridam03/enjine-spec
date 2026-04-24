import * as Sentry from '@sentry/nextjs'

export interface LogContext {
  service?: string
  action?: string
  companyId?: string
  userId?: string
  error?: unknown
  [key: string]: unknown
}

type ScopeLike = {
  setTag: (key: string, value: string) => void
  setExtra: (key: string, value: unknown) => void
  setLevel?: (level: 'warning') => void
}

function hasSentryClient(): boolean {
  return Boolean(Sentry.getClient())
}

function serializeError(error: unknown): unknown {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    }
  }

  return error
}

function createFallbackError(message: string, error: unknown): Error {
  if (error instanceof Error) {
    return error
  }

  if (typeof error === 'string' && error.length > 0) {
    return new Error(error)
  }

  if (error === undefined) {
    return new Error(message)
  }

  return Object.assign(new Error(message), { cause: error })
}

function applyScopeContext(scope: ScopeLike, message: string, context: LogContext): void {
  const { service, action, error, ...rest } = context

  if (service) {
    scope.setTag('service', service)
  }

  if (action) {
    scope.setTag('action', action)
  }

  scope.setExtra('log_message', message)

  if (error !== undefined) {
    scope.setExtra('error', serializeError(error))
  }

  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined) {
      scope.setExtra(key, value)
    }
  }
}

function logToConsole(method: 'error' | 'warn' | 'log', message: string, context: LogContext): void {
  if (Object.keys(context).length === 0) {
    console[method](message)
    return
  }

  console[method](message, context)
}

export const logger = {
  error(message: string, context: LogContext = {}): void {
    logToConsole('error', message, context)

    if (!hasSentryClient()) {
      return
    }

    Sentry.withScope(scope => {
      applyScopeContext(scope as ScopeLike, message, context)
      Sentry.captureException(createFallbackError(message, context.error))
    })
  },

  warn(message: string, context: LogContext = {}): void {
    logToConsole('warn', message, context)

    if (!hasSentryClient()) {
      return
    }

    Sentry.withScope(scope => {
      const typedScope = scope as ScopeLike
      typedScope.setLevel?.('warning')
      applyScopeContext(typedScope, message, context)
      Sentry.captureMessage(message, 'warning')
    })
  },

  info(message: string, context: LogContext = {}): void {
    logToConsole('log', message, context)
  },
}
