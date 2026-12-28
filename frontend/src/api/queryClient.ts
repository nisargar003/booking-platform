import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './errors'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Retrying cannot fix a request the API has rejected, such as a 404.
        retry: (failures, error) => !(error instanceof ApiError && error.status < 500) && failures < 2,
      },
    },
  })
}
