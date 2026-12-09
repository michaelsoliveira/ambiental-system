'use client'

import { QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from 'next-themes'
import { ReactNode } from 'react'

import { ChunkLoadRecovery } from '@/components/chunk-load-recovery'
import { AuthProvider } from '@/context/AuthContext'
import { queryClient } from '@/lib/react-query'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          disableTransitionOnChange
        >
          <AuthProvider>
            <ChunkLoadRecovery />
            {children}
          </AuthProvider>
        </ThemeProvider>
    </QueryClientProvider>
  )
}