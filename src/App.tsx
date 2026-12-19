/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';
import type { GovernanceStateResponse } from './types/governance';
import { DashboardPage } from './components/dashboard/DashboardPage';
import { SeedShopPage } from './components/shop/SeedShopPage';

type AppRoute = '/dashboard' | '/shop';

function resolveRouteFromLocation(): AppRoute {
  if (typeof window === 'undefined') return '/dashboard';
  return window.location.pathname.startsWith('/shop') ? '/shop' : '/dashboard';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => resolveRouteFromLocation());
  const [searchQuery, setSearchQuery] = useState<string>('user_402');
  const [state, setState] = useState<GovernanceStateResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (typeof window !== 'undefined' && window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const fetchState = useCallback(async (query: string) => {
    const clean = query.trim() || 'user_402';
    setSearchQuery(clean);
    setError(null);
    try {
      const res = await fetch(`/api/governance/state?query=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to load governance state');
      }
      setState(data as GovernanceStateResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach governance API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState('user_402');
  }, [fetchState]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (route === '/shop') {
    return (
      <SeedShopPage
        state={state}
        onStateUpdate={setState}
        onNavigateDashboard={() => navigate('/dashboard')}
        onRefreshState={() => fetchState(searchQuery)}
      />
    );
  }

  return (
    <DashboardPage
      state={state}
      loading={loading}
      error={error}
      searchQuery={searchQuery}
      onFetchState={fetchState}
      onStateUpdate={setState}
      onNavigateShop={() => navigate('/shop')}
    />
  );
}
