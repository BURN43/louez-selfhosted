'use client'

import { createContext, useContext } from 'react'

import type { OptionalModule } from '@/lib/hidden-modules'
import { UPSTREAM_SOURCE_URL } from '@/lib/source-code'

export interface InstanceConfig {
  /** Single-store, single-origin deployment (any LOUEZ_MODE but 'platform'). */
  standalone: boolean
  /** Whether an outgoing email transport (SMTP) is configured. */
  emailConfigured: boolean
  /** Whether Google OAuth sign-in is configured. */
  googleAuthConfigured: boolean
  /**
   * Whether the instance bills its stores (LOUEZ_BILLING=cloud). Off, every plan,
   * upgrade, referral and billing prompt is hidden.
   */
  billingEnabled: boolean
  /** Where the running version's source is published (LOUEZ_SOURCE_URL). */
  sourceUrl: string
  /** The operator hosts the instance itself: nothing of Louez's own news is shown. */
  selfHosted?: boolean
  /** Modules whose service is not configured here, left out of the dashboard's menus. */
  hiddenModules?: readonly OptionalModule[]
}

// Defaults mirror the platform/cloud deployment so a component rendered
// outside the provider (tests, isolated stories) behaves like today.
const InstanceConfigContext = createContext<InstanceConfig>({
  standalone: false,
  emailConfigured: true,
  googleAuthConfigured: true,
  billingEnabled: true,
  sourceUrl: UPSTREAM_SOURCE_URL,
})

/**
 * Exposes server-only instance capabilities to client components.
 *
 * The deployment mode and configured-integration flags live in server env
 * vars (never NEXT_PUBLIC_*: the published Docker image is built without
 * them), so the root layout computes them server-side and hands them to the
 * client tree through this provider.
 */
export function InstanceProvider({
  config,
  children,
}: {
  config: InstanceConfig
  children: React.ReactNode
}) {
  return (
    <InstanceConfigContext.Provider value={config}>
      {children}
    </InstanceConfigContext.Provider>
  )
}

const NO_MODULES: readonly OptionalModule[] = []

/** The modules the dashboard's menus leave out (none outside the dashboard). */
export function useHiddenModules(): readonly OptionalModule[] {
  return useContext(InstanceConfigContext).hiddenModules ?? NO_MODULES
}

export function useInstanceConfig(): InstanceConfig {
  return useContext(InstanceConfigContext)
}
