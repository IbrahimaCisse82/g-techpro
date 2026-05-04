import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Unavailability = Tables<"technician_unavailabilities">;

export function useUnavailabilities(companyId: string | null) {
  const [items, setItems] = useState<Unavailability[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    const { data } = await supabase
      .from("technician_unavailabilities")
      .select("*")
      .eq("company_id", companyId)
      .order("start_at", { ascending: true });
    setItems(data || []);
    setLoading(false);
  }, [companyId]);

  useEffect(() => { reload(); }, [reload]);

  const isUnavailable = useCallback((userId: string, at: string | Date) => {
    const d = new Date(at).getTime();
    return items.some((u) => u.user_id === userId && new Date(u.start_at).getTime() <= d && new Date(u.end_at).getTime() >= d);
  }, [items]);

  const create = async (payload: Omit<Unavailability, "id" | "created_at">) => {
    const { error } = await supabase.from("technician_unavailabilities").insert(payload);
    if (!error) reload();
    return { error };
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("technician_unavailabilities").delete().eq("id", id);
    if (!error) reload();
    return { error };
  };

  return { items, loading, reload, isUnavailable, create, remove };
}