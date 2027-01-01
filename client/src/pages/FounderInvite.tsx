import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "../contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";

export default function FounderInvite() {
  const { user, refreshUser, isInitializing } = useAuth();
  const [,setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [code,setCode] = useState(() => new URLSearchParams(window.location.hash.split("?")[1] || "").get("code") || "");
  const [email,setEmail] = useState("");
  const [firstName,setFirstName] = useState("");
  const [lastName,setLastName] = useState("");
  const [businessName,setBusinessName] = useState("");
  const [password,setPassword] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [activated,setActivated] = useState(false);

  async function redeem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const response = await fetch("/api/founder-invite/redeem", {
        method:"POST", credentials:"include", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({code,email,firstName,lastName,businessName,password}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to redeem your invitation.");
      setActivated(true);
      setPassword("");
      await refreshUser();
      queryClient.invalidateQueries({queryKey:["/api/founding-spots"]});
      queryClient.invalidateQueries({queryKey:["/api/stats"]});
      setLocation("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to redeem your invitation.");
    } finally {setBusy(false);}
  }

  if (isInitializing) return <div className="p-12 text-center">Loading your account…</div>;
  return (
    <main className="min-h-[80vh] px-4 py-12 flex items-center justify-center">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-black mb-2">Your Founder Invitation</h1>
          <p className="text-sm text-muted-foreground">Complimentary lifetime Founding Membership of Cornerstone Directory. No payment, no renewal, and no credit card required.</p>
        </div>
        <Card>
          <CardContent className="p-6">
            {activated ? <div className="space-y-3"><p className="font-bold">Your Founding Membership is active.</p><Link href="/dashboard"><Button className="w-full">Go to my dashboard</Button></Link></div> :
            user && user.membershipTier !== "free" ? <div className="space-y-3"><p>This account already has membership. If this invitation is for a different account, sign out first.</p><Link href="/dashboard"><Button className="w-full">My dashboard</Button></Link></div> :
            <form onSubmit={redeem} className="space-y-4">
              <div>
                <Label htmlFor="founder-code">Invitation code</Label>
                <Input id="founder-code" required value={code} onChange={e=>setCode(e.target.value)} placeholder="CD-F-…" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={80} />
              </div>
              {user ? <p className="text-sm text-muted-foreground">Redeem for <strong>{user.email}</strong>. The invitation must match this account's email.</p> :
                <>
                  <div><Label htmlFor="invite-email">Invited email</Label><Input id="invite-email" required type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label htmlFor="invite-first-name">First name</Label><Input id="invite-first-name" required maxLength={100} autoComplete="given-name" value={firstName} onChange={e=>setFirstName(e.target.value)} /></div>
                    <div><Label htmlFor="invite-last-name">Last name</Label><Input id="invite-last-name" required maxLength={100} autoComplete="family-name" value={lastName} onChange={e=>setLastName(e.target.value)} /></div>
                  </div>
                  <div><Label htmlFor="invite-business">Business name (optional)</Label><Input id="invite-business" maxLength={200} autoComplete="organization" value={businessName} onChange={e=>setBusinessName(e.target.value)} /></div>
                  <div><Label htmlFor="invite-password">Create password</Label><Input id="invite-password" required type="password" minLength={8} maxLength={256} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} /></div>
                </>
              }
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={busy} className="w-full brand-gradient text-primary-foreground font-black">{busy ? "Activating…" : "Activate My Founding Membership"}</Button>
              <p className="text-xs text-muted-foreground text-center">Single use. Invitations expire 30 days after issue and are subject to Founder spot availability.</p>
            </form>}
            {!user && <p className="text-sm text-center mt-4">Already have a free account?{" "}<Link className="text-primary font-semibold underline" href={"/login?redirect="+encodeURIComponent("/founder-invite?code="+encodeURIComponent(code))}>Sign in to redeem</Link>.</p>}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
