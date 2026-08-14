import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

const VAPID_PUBLIC_KEY = "BPYcSNOxz42lej5h6MBiLI3DySZjV5dJB8qX7Fv2EXlqoDkaiZuxsveFiN6QDjBaa7thi2c2R_KMWROtG4BFhdA";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return new Uint8Array([...raw].map((c) => c.charCodeAt(0)));
}

function bufToB64(buf: ArrayBuffer | null) {
  if (!buf) return "";
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

export function usePushNotifications(userId: string | null, companyId: string | null) {
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== "undefined" ? Notification.permission : "default"
  );
  const supported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;

  const subscribe = useCallback(async () => {
    if (!supported || !userId) return;
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") return;
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
      }
      const json = sub.toJSON();
      await supabase.from("push_subscriptions").upsert(
        {
          user_id: userId,
          company_id: companyId,
          endpoint: sub.endpoint,
          keys_p256dh: (json.keys as { p256dh?: string; auth?: string } | undefined)?.p256dh || bufToB64(sub.getKey("p256dh")),
          keys_auth: (json.keys as { p256dh?: string; auth?: string } | undefined)?.auth || bufToB64(sub.getKey("auth")),
          user_agent: navigator.userAgent,
        },
        { onConflict: "endpoint" }
      );
    } catch (e) {
      console.error("Push subscribe failed", e);
    }
  }, [supported, userId, companyId]);

  return { supported, permission, subscribe };
}