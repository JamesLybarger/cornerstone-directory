import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { Link, useLocation } from "wouter";
import FounderInvitationsAdmin, { founderAdminRequest } from "./FounderInvitationsAdmin";
import ReferralRewardsAdmin from "./ReferralRewardsAdmin";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Trash2, Users, ShieldAlert, RefreshCw, Building2, Pencil, Archive, ArchiveRestore } from "lucide-react";

export default function Admin() {
  const { user, isInitializing } = useAuth();
  if (isInitializing) return <p className="p-12 text-center">Loading your account…</p>;
  if (!user) return <div className="p-12 text-center space-y-4"><h1 className="font-black text-2xl">Admin Panel</h1><p>Sign in with your administrator account.</p><Link href="/login?redirect=/admin"><Button>Sign In</Button></Link></div>;
  if (user.role !== "admin") return <div className="p-12 text-center"><h1 className="font-black text-2xl">Access restricted</h1><p>Administrator account required.</p><Link href="/dashboard" className="text-primary underline">Return to dashboard</Link></div>;
  return <AdminPanel />;
}

function AdminPanel() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [wiped, setWiped] = useState(false);


  const { data: members = [], isLoading } = useQuery({
    queryKey: ["/api/members"],
    queryFn: () => apiRequest("GET", "/api/members").then(r => r.json()),
  });

  const { data: listings = [], isLoading: listingsLoading, isError: listingsError } = useQuery({
    queryKey: ["/api/admin/businesses"],
    queryFn: () => apiRequest("GET", "/api/admin/businesses").then(r => r.json()),
  });
  const activeCount = (listings as any[]).filter(b => !b.isArchived).length;

  // Build a map of userId -> member name for owner display
  const memberMap = (members as any[]).reduce((acc: any, m: any) => {
    acc[m.id] = `${m.firstName} ${m.lastName}`;
    return acc;
  }, {});

  const archiveListingMutation = useMutation({
    mutationFn: ({id, archived}: {id:number; archived:boolean}) =>
      apiRequest("PATCH", `/api/admin/businesses/${id}/archive`, { archived }),
    onSuccess: (_data, {archived}) => {
      toast({ title: archived ? "Listing archived" : "Listing restored", duration: 3000 });
      for (const key of ["/api/admin/businesses", "/api/businesses", "/api/businesses/featured", "/api/stats"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const wipeMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/admin/wipe-test-users", {}),
    onSuccess: async (res) => {
      const data = await res.json();
      toast({ title: "Done", description: data.message, duration: 6000 });
      setWiped(true);
      queryClient.invalidateQueries({ queryKey: ["/api/members"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const grantMutation = useMutation({
    mutationFn: (id: number) => founderAdminRequest("POST", "/api/admin/founder-invites/grant", {userId:id}),
    onSuccess: () => {
      toast({title:"Complimentary Founding Membership activated"});
      for (const key of ["/api/members","/api/admin/founder-invites","/api/founding-spots","/api/stats"]) queryClient.invalidateQueries({queryKey:[key]});
    },
    onError: (e: Error) => toast({title:"Unable to grant membership",description:e.message,variant:"destructive"}),
  });

  const tierColor = (tier: string) => {
    if (tier === "founding") return "bg-yellow-600 text-white";
    if (tier === "annual") return "bg-blue-600 text-white";
    return "bg-gray-600 text-white";
  };

  return (
    <div className="min-h-screen bg-background p-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3 mb-8">
        <ShieldAlert className="w-7 h-7 text-primary" />
        <h1 className="text-2xl font-black text-foreground">Admin Panel</h1>
      </div>

      <Button variant="outline" onClick={() => setLocation("/admin/churches")} className="mb-4">Manage Church Listings</Button>
      <FounderInvitationsAdmin />
      <ReferralRewardsAdmin />
      {/* Wipe Test Users */}
      <Card className="mb-8 border-destructive/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <Trash2 className="w-5 h-5" /> Wipe Test Users
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Deletes accounts except admin (ID 1), LyMade Crafts (ID 2), accounts with church listings, redeemed complimentary Founder accounts, and accounts with referral payment or reward records. WARNING: This can delete other real member accounts. Use only to clean up test signups.
          </p>
          {wiped ? (
            <p className="text-green-500 font-semibold">✅ Test users deleted.</p>
          ) : (
            <Button
              variant="destructive"
              onClick={() => { if (window.confirm("This permanently deletes unprotected accounts, including real members. Continue only if you intend to wipe them.")) wipeMutation.mutate(); }}
              disabled={wipeMutation.isPending}
              data-testid="btn-wipe-test-users"
            >
              {wipeMutation.isPending ? <><RefreshCw className="w-4 h-4 mr-2 animate-spin" /> Deleting...</> : "Delete All Test Users"}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Directory Listings */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="w-5 h-5" /> Directory Listings ({activeCount} published)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-3">Archive hides a listing from the public directory without deleting the record or member account. Use Restore to publish it again.</p>
          {listingsLoading && <p className="text-sm" role="status">Loading directory listings…</p>}
          {listingsError && <p className="text-sm text-destructive" role="alert">Unable to load directory listings.</p>}
          <div className="space-y-2">
            {listings.map((b: any) => (
              <div key={b.id} className="flex items-center justify-between p-3 rounded-lg bg-card border border-border">
                <div>
                  <p className="font-semibold text-sm text-foreground">{b.businessName} {b.isArchived && <Badge variant="secondary">Archived</Badge>}</p>
                  <p className="text-xs text-muted-foreground">{b.city}, {b.state} — {b.category}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Owner: {memberMap[b.userId] || `User #${b.userId}`}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setLocation(`/listings/${b.id}/edit`)}
                    data-testid={`btn-edit-listing-${b.id}`}
                  >
                    <Pencil className="w-3 h-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant={b.isArchived ? "default" : "outline"}
                    onClick={() => {
                      if (window.confirm(b.isArchived ? `Restore "${b.businessName}" to the public directory?` : `Archive "${b.businessName}"? It will be hidden from the public directory.`)) {
                        archiveListingMutation.mutate({id:b.id, archived:!b.isArchived});
                      }
                    }}
                    disabled={archiveListingMutation.isPending}
                    data-testid={`btn-archive-listing-${b.id}`}
                    aria-label={`${b.isArchived ? "Restore" : "Archive"} ${b.businessName}`}
                  >
                    {b.isArchived ? <ArchiveRestore className="w-3 h-3 mr-1" /> : <Archive className="w-3 h-3 mr-1" />}
                    {b.isArchived ? "Restore" : "Archive"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Member List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5" /> All Members ({members.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground text-sm">Loading...</p>
          ) : (
            <div className="space-y-2">
              {members.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between p-3 rounded-lg bg-card border border-border">
                  <div>
                    <p className="font-semibold text-sm text-foreground">{m.firstName} {m.lastName}</p>
                    <p className="text-xs text-muted-foreground">{m.email}</p>
                  </div>
                  <div className="flex flex-wrap justify-end items-center gap-2">
                    <Badge className={`text-xs ${tierColor(m.membershipTier)}`}>
                      {m.membershipTier}
                    </Badge>
                    {m.membershipTier === "free" && m.role === "member" && m.isActive !== false && (
                      <Button size="sm" variant="outline" disabled={grantMutation.isPending} onClick={() => {
                        if (window.confirm("Grant " + m.email + " a complimentary lifetime Founding Membership? This uses one Founder spot. Do not grant if this member has an outstanding payment or checkout.")) grantMutation.mutate(m.id);
                      }}>Grant Founder</Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
