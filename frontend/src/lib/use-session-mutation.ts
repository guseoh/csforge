import { useMutation, type UseMutationOptions } from '@tanstack/react-query'
import { getSessionGeneration } from './session-generation'

/** Prevents a mutation from changing the UI after its authenticated session ends. */
export function useSessionMutation<TData, TError = Error, TVariables = void>(
  options: Omit<UseMutationOptions<TData, TError, TVariables, number>, 'onMutate'>,
) {
  return useMutation({
    ...options,
    onMutate: getSessionGeneration,
    onSuccess: (data, variables, generation) => {
      if (generation === getSessionGeneration()) return options.onSuccess?.(data, variables, generation)
    },
    onError: (error, variables, generation) => {
      if (generation === getSessionGeneration()) return options.onError?.(error, variables, generation)
    },
    onSettled: (data, error, variables, generation) => {
      if (generation === getSessionGeneration()) return options.onSettled?.(data, error, variables, generation)
    },
  })
}
