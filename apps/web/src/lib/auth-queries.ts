import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { LoginBody, MeResponse, RegisterBody } from "@workspace/shared";
import {
  apiLogin,
  apiLogout,
  apiRegister,
  authResponseToMe,
  fetchMe,
  saveAuthSession,
} from "./api-client";

export const authKeys = {
  all: ["auth"] as const,
  me: () => [...authKeys.all, "me"] as const,
};

export function useMeQuery(enabled = true) {
  return useQuery({
    queryKey: authKeys.me(),
    queryFn: fetchMe,
    enabled,
    retry: false,
  });
}

export function useLoginMutation() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: LoginBody) => apiLogin(body),
    onSuccess: (data) => {
      saveAuthSession(data);
      queryClient.setQueryData<MeResponse>(authKeys.me(), authResponseToMe(data));
      router.push("/dashboard");
    },
  });
}

export function useRegisterMutation() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: RegisterBody) => apiRegister(body),
    onSuccess: (data) => {
      saveAuthSession(data);
      queryClient.setQueryData<MeResponse>(authKeys.me(), authResponseToMe(data));
      router.push("/dashboard");
    },
  });
}

export function useLogoutMutation() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: apiLogout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: authKeys.all });
      router.push("/login");
    },
  });
}
