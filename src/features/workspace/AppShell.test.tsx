import { render, screen, waitForElementToBeRemoved, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/features/workspace/AppShell';
import { DashboardCatalog } from '@/features/workspace/DashboardCatalog';
import { DEFAULT_PREFERENCES, usePreferencesStore } from '@/stores/preferences';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn() }),
}));

describe('AppShell and DashboardCatalog', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.dataset['theme'] = 'dark';
    usePreferencesStore.setState({
      theme: DEFAULT_PREFERENCES.theme,
      inspectorOpen: DEFAULT_PREFERENCES.inspectorOpen,
      hydrated: false,
    });
  });

  it('renders all 32 modules as ready links with zero dead hash links', () => {
    const { container } = render(
      <AppShell title="Catalog">
        <DashboardCatalog />
      </AppShell>,
    );

    expect(container.querySelectorAll('a[href="#"]').length).toBe(0);

    const catalog = screen.getByRole('region', { name: 'Algorithm catalog' });
    expect(within(catalog).queryAllByText('Planned')).toHaveLength(0);
    expect(within(catalog).getAllByText('Ready')).toHaveLength(32);
    expect(within(catalog).queryAllByRole('link')).toHaveLength(32);
    expect(within(catalog).getByRole('link', { name: /Bubble Sort/i })).toHaveAttribute(
      'href',
      '/sorting/bubble',
    );
    expect(within(catalog).getByRole('link', { name: /Counting Sort/i })).toHaveAttribute(
      'href',
      '/sorting/counting',
    );
    expect(within(catalog).getByRole('link', { name: /Circular Queue/i })).toHaveAttribute(
      'href',
      '/linear/circular-queue',
    );
    expect(within(catalog).getByRole('link', { name: /Doubly Linked List/i })).toHaveAttribute(
      'href',
      '/linear/doubly-linked-list',
    );
    expect(within(catalog).getByRole('link', { name: /Dijkstra/i })).toHaveAttribute(
      'href',
      '/graphs/dijkstra',
    );
    expect(within(catalog).getByRole('link', { name: /AVL Tree/i })).toHaveAttribute(
      'href',
      '/trees/avl',
    );
    expect(within(catalog).getByRole('link', { name: /Bellman-Ford/i })).toHaveAttribute(
      'href',
      '/graphs/bellman-ford',
    );
    expect(within(catalog).getByRole('link', { name: /Topological Sort/i })).toHaveAttribute(
      'href',
      '/graphs/topological-sort',
    );
    expect(within(catalog).queryAllByRole('button')).toHaveLength(0);
    expect(within(catalog).getByText('Matrix Chain Multiplication')).toBeInTheDocument();
  });

  it('toggles theme via header control and updates document data-theme', async () => {
    const user = userEvent.setup();
    render(
      <AppShell title="Catalog">
        <DashboardCatalog />
      </AppShell>,
    );

    const toggle = screen.getByTestId('theme-toggle');
    expect(document.documentElement.dataset['theme']).toBe('dark');

    await user.click(toggle);
    expect(document.documentElement.dataset['theme']).toBe('light');

    await user.click(toggle);
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('opens command palette, filters, switches theme, and navigates ready items', async () => {
    const user = userEvent.setup();
    render(
      <AppShell title="Catalog">
        <DashboardCatalog />
      </AppShell>,
    );

    await user.click(screen.getByTestId('command-palette-trigger'));
    const dialog = await screen.findByTestId('command-palette');
    expect(dialog).toBeInTheDocument();

    const search = within(dialog).getByLabelText('Search commands');
    await user.type(search, 'light');
    await user.click(within(dialog).getByRole('button', { name: /Switch to light theme/i }));

    expect(document.documentElement.dataset['theme']).toBe('light');
    await waitForElementToBeRemoved(() => screen.queryByTestId('command-palette'));

    await user.keyboard('{Control>}k{/Control}');
    const reopened = await screen.findByTestId('command-palette');
    const reopenedSearch = within(reopened).getByLabelText('Search commands');
    await user.type(reopenedSearch, 'Bellman-Ford');
    const item = within(reopened).getByRole('button', { name: /Bellman-Ford/i }).closest('li');
    expect(item).toHaveAttribute('data-status', 'ready');

    await user.keyboard('{Escape}');
    await waitForElementToBeRemoved(() => screen.queryByTestId('command-palette'));
  });
});
