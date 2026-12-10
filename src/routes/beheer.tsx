import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { AppShell, FullPageMessage } from "@/components/app-shell";
import { supabase } from "@/integrations/supabase/client";
import { useRequireAal2 } from "@/lib/auth";
import { useIsAdmin } from "@/lib/data";

export const Route = createFileRoute("/beheer")({
  head: () => ({
    meta: [
      { title: "Beheer — Werktijd" },
      { name: "description", content: "Overzicht van gebruikers." },
    ],
  }),
  component: BeheerPage,
});

function BeheerPage() {
  const auth = useRequireAal2();
  if (!auth.ready || !auth.session)
    return <FullPageMessage>Laden…</FullPageMessage>;
  return (
    <AppShell userId={auth.session.user.id}>
      <Beheer userId={auth.session.user.id} />
    </AppShell>
  );
}

function Beheer({ userId }: { userId: string }) {
  const admin = useIsAdmin(userId);
  const users = useQuery({
    queryKey: ["admin-users"],
    enabled: admin.data === true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_users");
      if (error) throw error;
      return data;
    },
  });

  if (admin.isLoading)
    return <div className="text-sm text-muted-foreground">Laden…</div>;
  if (!admin.data)
    return <div className="text-sm text-muted-foreground">Geen toegang.</div>;

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Beheer</h1>
      <p className="text-sm text-muted-foreground">
        Je ziet hier alleen wie een account heeft. De uren, verlof en fietsdagen
        van collega’s zijn niet zichtbaar in de app.
      </p>
      {users.isLoading ? (
        <div className="text-sm text-muted-foreground">Laden…</div>
      ) : (
        <div className="rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Naam</th>
                <th className="px-3 py-2">Aangemaakt</th>
              </tr>
            </thead>
            <tbody>
              {(users.data ?? []).map((u, i) => (
                <tr key={i} className="border-t">
                  <td className="px-3 py-1.5">{u.display_name || "—"}</td>
                  <td className="px-3 py-1.5">
                    {new Date(u.created_at).toLocaleDateString("nl-BE")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
