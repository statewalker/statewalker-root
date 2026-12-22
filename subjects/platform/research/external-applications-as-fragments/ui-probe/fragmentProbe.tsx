// PROBE (statewalker-root#1049): the whole app as one component another page's React mounts.
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { TooltipProvider } from '@cloudflare/kumo'
import { ListViewPrefsContext, MotionProvider } from '@gadgets/ui'
import { keepListViewOnDevice } from './prefs/listView'
import { stringifyRoutedSearch } from './routedSearch'
import { routeTree } from './routeTree.gen'
import { ErrorBoundary } from './rpc/ErrorBoundary'
import './styles.css'
export { storeToken } from './rpc/token'
export const makeRouter = (path = '/') => createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }), stringifySearch: stringifyRoutedSearch } as never)
export const CloudflareOs = ({ router }: { router: never }) => (
  <ErrorBoundary><MotionProvider><ListViewPrefsContext value={keepListViewOnDevice}><TooltipProvider>
    <RouterProvider router={router} />
  </TooltipProvider></ListViewPrefsContext></MotionProvider></ErrorBoundary>
)
