/**
 * FormErrorActionProvider - lets an app add its own next step to form errors
 *
 * Shared error displays (FormSheet, FormErrorBanner) know nothing about the
 * app around them. An app that wants a link beside certain errors, such as an
 * upgrade link for a plan limit, provides a resolver once near its root; every
 * error display under it asks the resolver for an action by the error's code.
 */

import { createContext, useContext, type ReactNode } from "react";

/** The parts of a form error a resolver may branch on. */
export interface FormErrorActionInput {
  message: string;
  /** Catalog code, such as `DUPLICATE_RESOURCE`. */
  code?: string;
}

/** Returns the action to show beside `error`, or null for none. */
export type FormErrorActionResolver = (error: FormErrorActionInput) => ReactNode;

const FormErrorActionContext = createContext<FormErrorActionResolver | null>(null);

export interface FormErrorActionProviderProps {
  resolve: FormErrorActionResolver;
  children: ReactNode;
}

export function FormErrorActionProvider({
  resolve,
  children,
}: FormErrorActionProviderProps): ReactNode {
  return (
    <FormErrorActionContext.Provider value={resolve}>{children}</FormErrorActionContext.Provider>
  );
}

/**
 * The action for a form error, or null. Plain-string errors carry no code, so
 * they never get one.
 */
export function useFormErrorAction(
  error: string | FormErrorActionInput | null | undefined
): ReactNode {
  const resolve = useContext(FormErrorActionContext);
  if (!resolve || typeof error !== "object" || error === null) return null;
  return resolve(error);
}
