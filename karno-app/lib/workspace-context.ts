"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

const STORAGE_KEY = "karno-active-workspace";

export async function getActiveWorkspaceMembership(supabase: SupabaseClient, userId: string): Promise<{ data: { workspace_id: string }[] | null; error: { message: string } | null }> {
  const { data, error } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", userId);
  if (error) return { data: null, error };
  const memberships = (data ?? []).filter((row: { workspace_id: string | null }) => Boolean(row.workspace_id)) as { workspace_id: string }[];
  if (!memberships.length) return { data: [], error: null };
  let selected = "";
  if (typeof window !== "undefined") selected = window.localStorage.getItem(STORAGE_KEY) ?? "";
  const active = memberships.find((row) => row.workspace_id === selected) ?? memberships[0];
  return { data: [active], error: null };
}

export function setActiveWorkspaceId(workspaceId: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, workspaceId);
  window.dispatchEvent(new CustomEvent("karno-workspace-change", { detail: { workspaceId } }));
}
