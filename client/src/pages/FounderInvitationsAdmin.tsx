import { useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Invite = {id:number;email:string;source:string;expires_at:string;created_at:string;redeemed_at:string|null;status:string};
type Created = {id:number;email:string;code:string;expires_at:string};
const endpoint="/api/admin/founder-invites";

export async function founderAdminRequest<T>(method:string,path:string,body?:unknown):Promise<T> {
  const res = await fetch(path,{method,credentials:"include",headers:{"Content-Type":"application/json"},body:body === undefined ? undefined : JSON.stringify(body)});
  const data=await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}
export default function FounderInvitationsAdmin() {
  const queryClient=useQueryClient();
  const [email,setEmail]=useState("");
  const [issued,setIssued]=useState<Created|null>(null);
  const [copied,setCopied]=useState(false);
  const [error,setError]=useState("");
  const {data:invites=[],isLoading,isError}=useQuery<Invite[]>({queryKey:[endpoint],queryFn:()=>founderAdminRequest("GET",endpoint)});
  const create=useMutation({
    mutationFn:()=>founderAdminRequest<Created>("POST",endpoint,{email}),
    onSuccess:result=>{setIssued(result);setEmail("");setCopied(false);setError("");queryClient.invalidateQueries({queryKey:[endpoint]});},
    onError:e=>setError(e.message),
  });
  const revoke=useMutation({
    mutationFn:(id:number)=>founderAdminRequest("POST",endpoint+"/"+id+"/revoke",{}),
    onSuccess:()=>{setIssued(null);setError("");queryClient.invalidateQueries({queryKey:[endpoint]});},
    onError:e=>setError(e.message),
  });
  const link=issued ? "https://cornerstonedirectory.com/#/founder-invite?code="+encodeURIComponent(issued.code) : "";
  async function copy() {
    try {await navigator.clipboard.writeText(link);setCopied(true);}
    catch {setCopied(false);setError("Select and copy the invitation link manually.");}
  }
  function createInvite(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (issued && !window.confirm("The previous code is shown only once. Have you saved its link?")) return;
    setError("");create.mutate();
  }

  return <Card className="mb-8 border-primary/40">
    <CardHeader><CardTitle>Complimentary Founder Invitations</CardTitle></CardHeader>
    <CardContent className="space-y-5">
      <p className="text-sm text-muted-foreground">Invite an individual to a full lifetime Founding Membership for $0. Each private code is linked to one email, can be used once, and expires in 30 days. A Founder spot is used only upon redemption; issuing a code does not reserve a spot. Separate from regular referral rewards and Awake AZ.</p>
      <form onSubmit={createInvite} className="space-y-3">
        <Label htmlFor="recipient-email">Recipient email</Label>
        <Input id="recipient-email" type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="recipient@example.com" />
        <Button type="submit" disabled={create.isPending||revoke.isPending}>{create.isPending?"Creating…":"Create Founder Invitation"}</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {issued && <div className="rounded-lg border border-primary/40 p-4 space-y-3">
        <p className="font-semibold text-sm">Invitation created for {issued.email}</p>
        <p className="text-xs text-muted-foreground">Save or send this private link now. The code will not be shown again after leaving this page. Do not post it publicly.</p>
        <Label htmlFor="invitation-link">Shareable link</Label>
        <Input id="invitation-link" readOnly value={link} onFocus={e=>e.target.select()}/>
        <Button variant="outline" onClick={copy}>{copied?"Copied":"Copy Invitation Link"}</Button>
        <Label htmlFor="invitation-code">Or send this code</Label>
        <Input id="invitation-code" readOnly value={issued.code} onFocus={e=>e.target.select()}/>
      </div>}
      <div className="border-t pt-4 space-y-2">
        <h3 className="font-semibold">Invitation history</h3>
        {isLoading?<p className="text-sm">Loading…</p>:isError?<p className="text-sm text-destructive">Unable to load invitation history. Reload the page.</p>:invites.length===0?<p className="text-sm text-muted-foreground">No invitations yet.</p>:invites.map(invite=>
          <div key={invite.id} className="border rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 break-all">
              <p className="text-sm font-semibold">{invite.email}</p>
              <p className="text-xs text-muted-foreground">{invite.source==="direct"?"Direct grant": "Expires "+new Date(invite.expires_at).toLocaleDateString()}{invite.redeemed_at?" • Activated "+new Date(invite.redeemed_at).toLocaleDateString():""}</p>
            </div>
            <div className="flex items-center gap-2"><Badge variant={invite.status==="redeemed"?"default":"secondary"}>{invite.status}</Badge>
              {invite.status==="pending" && <Button size="sm" variant="outline" disabled={revoke.isPending||create.isPending} onClick={()=>{if(window.confirm("Revoke this unused invitation? The link will stop working.")) revoke.mutate(invite.id);}}>Revoke</Button>}
            </div>
          </div>
        )}
      </div>
    </CardContent>
  </Card>;
}
