import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Church, MapPin, Globe, Mail, Clock, CheckCircle2, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "../contexts/AuthContext";
import { apiRequest } from "@/lib/queryClient";
import logo from "@/assets/cornerstone-mark.webp";

type Listing = {
  id:number; church_name:string; pastor_name:string; address:string; city:string; state:string; zip:string;
  website:string; public_email:string; phone:string; service_times:string; description:string; logo_url:string;
  status?:string; participation?:string; account_email?:string; amount_cents?:number;
};
const statusLabels: Record<string,string> = {
  pending:"Complimentary request pending", approved:"Ready for payment", active_paid:"Lifetime listing active",
  active_complimentary:"Complimentary lifetime listing active", declined:"Not listed", refunded:"Refunded — listing inactive",
};
const editableFields=[
  ["pastor_name","Pastor or church representative",true],["website","Church website (https://)",false],
  ["public_email","Public church email",false],["phone","Public church phone",false],
  ["service_times","Service times",false],["logo_url","Church logo URL (https://)",false],
] as const;

function Field({name,label,required=false,type="text",value}:{name:string;label:string;required?:boolean;type?:string;value?:string}) {
  return <label className="block text-sm font-medium space-y-1.5"><span>{label}{required?" *":""}</span><Input name={name} type={type} required={required} defaultValue={value} autoComplete={name==="password"?"new-password":undefined} maxLength={name==="password"?128:500} minLength={name==="password"?8:undefined}/></label>;
}
function Description({value}:{value?:string}) {
  return <label className="block text-sm font-medium space-y-1.5"><span>Church description *</span><textarea name="description" required maxLength={1500} rows={4} defaultValue={value} className="w-full rounded-md border border-input bg-background p-3 text-sm" /></label>;
}
function formData(form:HTMLFormElement) { return Object.fromEntries(new FormData(form).entries()); }
async function request(method:string,path:string,data?:unknown) {
  const res=await apiRequest(method,path,data);
  return res.json();
}
function errorText(e:unknown) { const m=e instanceof Error?e.message:"Something went wrong."; try{return JSON.parse(m.slice(m.indexOf("{"))).error||m;}catch{return m;} }

export function ChurchLanding(){
  return <div>
    <section className="relative overflow-hidden border-b border-primary/30 bg-gradient-to-b from-card to-background">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:py-24 grid items-center gap-10 md:grid-cols-[1.35fr_1fr]">
        <div>
          <p className="gold-text font-semibold tracking-widest text-sm uppercase mb-5">Arizona Church Initiative</p>
          <h1 className="font-display font-bold text-4xl sm:text-6xl leading-tight mb-5">A Movement,<br/><span className="gold-text">Not a Moment.</span></h1>
          <p className="text-xl sm:text-2xl font-bold mb-4">One Faith. Many Churches. One Kingdom.</p>
          <p className="text-muted-foreground text-lg leading-relaxed max-w-xl">Connecting churches, strengthening communities and building relationships that last. A special invitation to churches participating in Awake AZ.</p>
          <div className="flex flex-wrap gap-3 mt-8">
            <Link href="/church-register"><Button className="brand-gradient text-primary-foreground font-bold min-h-12 px-6">Register Your Church</Button></Link>
            <Link href="/churches"><Button variant="outline" className="min-h-12 px-6">Find a Church</Button></Link>
          </div>
        </div>
        <Card className="border-primary/40 shadow-xl">
          <CardContent className="p-7 sm:p-9">
            <img src={logo} alt="Cornerstone Directory" className="h-16 w-auto mb-6"/>
            <p className="text-muted-foreground text-sm">Special lifetime church listing</p>
            <p className="font-display gold-text text-5xl font-bold mt-2">$29.99</p>
            <p className="font-medium mt-2">One payment. Non-refundable. No annual renewal fees.</p>
            <ul className="space-y-4 my-7 text-sm">
              {["Dedicated church listing and website link","Service times, contact information and location","Manage your church information","No founding member position or referral credits"].map(item=><li key={item} className="flex gap-3 items-start"><CheckCircle2 className="w-5 h-5 shrink-0 text-primary"/>{item}</li>)}
            </ul>
            <p className="text-muted-foreground text-sm">Participating churches go straight to checkout. Organizing churches may request a complimentary lifetime listing.</p>
          </CardContent>
        </Card>
      </div>
    </section>
    <section className="max-w-5xl mx-auto px-5 py-12">
      <h2 className="font-display text-3xl font-bold mb-6">How it works</h2>
      <div className="grid sm:grid-cols-3 gap-5">
        {[["Register","Share your church information and confirm your participation in Awake AZ."],["Pay","Complete your secure one-time $29.99 payment. Organizing churches can request a complimentary listing."],["Connect","Your lifetime listing goes live automatically when payment is confirmed."]].map(([title,copy])=><Card key={title}><CardContent className="p-6"><h3 className="gold-text font-bold text-xl mb-2">{title}</h3><p className="text-muted-foreground leading-relaxed">{copy}</p></CardContent></Card>)}
      </div>
      <p className="mt-7 text-sm text-muted-foreground">This is an independent Cornerstone Directory initiative, not an official Awake AZ program or endorsement. Lifetime means for as long as Cornerstone Directory operates, subject to the <Link href="/church-terms" className="text-primary underline">church listing terms</Link>.</p>
      <Link href="/church-dashboard" className="inline-flex text-primary hover:underline mt-5">Already registered? Manage your church listing</Link>
    </section>
  </div>;
}
export function ChurchDirectory(){
  const [search,setSearch]=useState("");
  const [city,setCity]=useState("");
  const {data:churches=[],isLoading,isError,refetch}=useQuery<Listing[]>({queryKey:["/api/churches"],staleTime:30000});
  const cities=Array.from(new Set(churches.map(c=>c.city))).sort();
  const matches=churches.filter(c=>(!city||c.city===city)&&[c.church_name,c.city,c.pastor_name,c.zip,c.description].join(" ").toLowerCase().includes(search.toLowerCase().trim()));
  return <main className="max-w-6xl mx-auto px-4 py-12">
    <header className="flex flex-wrap items-end justify-between gap-4 mb-8"><div><p className="text-primary text-sm font-semibold">ARIZONA CHURCH INITIATIVE</p><h1 className="font-display font-bold text-4xl mt-2">Find a church</h1><p className="text-muted-foreground mt-2">Discover participating churches and connect directly with them.</p></div><Link href="/arizona-church-initiative"><Button variant="outline">List Your Church</Button></Link></header>
    <div className="flex flex-col sm:flex-row gap-3 mb-6">
      <div className="relative flex-1"><Search className="absolute top-3 left-3 w-4 h-4 text-muted-foreground"/><Input aria-label="Search churches" placeholder="Search by church, pastor, city or ZIP" className="pl-9" value={search} onChange={e=>setSearch(e.target.value)}/></div>
      <select className="border border-input bg-card rounded-md px-3 min-h-10" value={city} onChange={e=>setCity(e.target.value)} aria-label="Filter by city"><option value="">All Arizona cities</option>{cities.map(c=><option key={c}>{c}</option>)}</select>
    </div>
    {isLoading?<p>Loading churches…</p>:isError?<div><p>Could not load the directory.</p><Button variant="outline" onClick={()=>refetch()}>Retry</Button></div>:matches.length===0?<Card><CardContent className="p-8 text-center text-muted-foreground">{churches.length?"No churches match your search.":"No church listings have been published yet."}</CardContent></Card>:<><p className="text-sm text-muted-foreground mb-4">{matches.length} {matches.length===1?"church":"churches"} found</p><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{matches.map(c=><Card key={c.id}><CardContent className="p-6 space-y-3">
      <div className="flex gap-3 items-center">{c.logo_url?<img src={c.logo_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-12 h-12 rounded object-contain bg-muted"/>:<Church className="w-10 h-10 text-primary shrink-0"/>}<h2 className="font-bold text-xl">{c.church_name}</h2></div>
      <p className="text-sm text-muted-foreground">{c.pastor_name}</p><p className="flex gap-2 items-start text-sm"><MapPin className="w-4 h-4 shrink-0 text-primary"/>{c.address}, {c.city}, {c.state} {c.zip}</p>
      {c.service_times&&<p className="flex gap-2 items-start text-sm"><Clock className="w-4 h-4 shrink-0 text-primary"/>{c.service_times}</p>}
      <p className="text-sm leading-relaxed whitespace-pre-line">{c.description}</p>
      <div className="flex flex-wrap gap-3 text-sm text-primary">{c.website&&<a href={c.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1"><Globe className="w-4 h-4"/>Website</a>}{c.public_email&&<a href={"mailto:"+c.public_email} className="flex items-center gap-1"><Mail className="w-4 h-4"/>Email</a>}{c.phone&&<span className="text-foreground">{c.phone}</span>}</div>
      </CardContent></Card>)}</div></>}
  </main>;
}
export function ChurchRegister(){
  const {user,refreshUser}=useAuth();
  const [,navigate]=useLocation();
  const qc=useQueryClient();
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState("");
  const [choice,setChoice]=useState<"paid"|"organizing">("paid");
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setErr("");
    const d=formData(e.currentTarget);
    const {firstName,lastName,email,password,...churchFields}=d;
    const listing={...churchFields,listing_choice:choice,participating:d.participating==="on",terms:d.terms==="on",authorized:d.authorized==="on"};
    try{
      const registered=await request("POST","/api/churches/apply",{listing,account:{firstName,lastName,email,password}});
      await refreshUser().catch(()=>{});await qc.invalidateQueries({queryKey:["/api/churches/my"]});
      if(registered.status==="approved"){
        try {
          const checkout=await request("POST","/api/churches/"+registered.id+"/checkout",{});
          window.location.assign(checkout.url);
        } catch { navigate("/church-dashboard?payment=unavailable"); }
      } else navigate("/church-dashboard");
    }catch(e){setErr(errorText(e));await refreshUser();}finally{setBusy(false);}
  }
  return <main className="max-w-3xl mx-auto px-4 py-12">
    <Link href="/arizona-church-initiative" className="text-primary text-sm">Arizona Church Initiative</Link>
    <h1 className="font-display text-4xl font-bold mt-3">Register your church</h1>
    <p className="text-muted-foreground mt-3 mb-7">Register your participating church for a one-time, non-refundable $29.99 lifetime listing. Your listing activates automatically when payment is confirmed.</p>
    <form onSubmit={submit} className="space-y-6">
      {!user&&<Card><CardContent className="p-6 space-y-4"><h2 className="text-xl font-bold">Your account</h2><p className="text-sm text-muted-foreground">Already have an account? <Link href="/login?redirect=/church-register" className="text-primary underline">Sign in first</Link>.</p><div className="grid sm:grid-cols-2 gap-4"><Field name="firstName" label="First name" required/><Field name="lastName" label="Last name" required/><Field name="email" label="Account email (private)" required type="email"/><Field name="password" label="Password (at least 8 characters)" required type="password"/></div></CardContent></Card>}
      <Card><CardContent className="p-6 space-y-4"><h2 className="text-xl font-bold">Church information</h2><p className="text-sm text-muted-foreground">These details appear publicly once your payment is confirmed or a complimentary listing is granted.</p>
      <Field name="church_name" label="Church name" required/><Field name="address" label="Street address" required/><div className="grid sm:grid-cols-3 gap-3"><Field name="city" label="City" required/><label className="block text-sm font-medium space-y-1.5"><span>State</span><Input value="Arizona" readOnly/></label><Field name="zip" label="ZIP code" required/></div>
      {editableFields.map(([name,label,required])=><Field key={name} name={name} label={label} required={required} type={name==="public_email"?"email":name==="website"||name==="logo_url"?"url":"text"}/>)}
      <Description/>
      </CardContent></Card>
      <Card><CardContent className="p-6 space-y-4"><h2 className="text-xl font-bold">Choose your lifetime listing</h2>
        <label className="flex gap-3 items-start rounded-md border border-input p-4"><input type="radio" name="listing_choice" checked={choice==="paid"} onChange={()=>setChoice("paid")} className="mt-1 accent-[hsl(var(--primary))]"/><span><strong>Participating church — $29.99</strong><span className="block text-sm text-muted-foreground">One payment, automatic listing activation after payment.</span></span></label>
        <label className="flex gap-3 items-start rounded-md border border-input p-4"><input type="radio" name="listing_choice" checked={choice==="organizing"} onChange={()=>setChoice("organizing")} className="mt-1 accent-[hsl(var(--primary))]"/><span><strong>Organizing church — complimentary request</strong><span className="block text-sm text-muted-foreground">For churches helping organize Awake AZ. No payment is due while we confirm your role.</span></span></label>
        {choice==="organizing"&&<label className="block text-sm font-medium space-y-2"><span>Briefly describe your organizing role *</span><textarea name="participation" required maxLength={500} rows={3} className="w-full rounded-md border border-input bg-background p-3" /></label>}
        <label className="flex gap-3 text-sm items-start"><input type="checkbox" name="participating" required className="mt-1 accent-[hsl(var(--primary))]"/>Our Arizona church is participating in Awake AZ.</label><label className="flex gap-3 text-sm items-start"><input type="checkbox" name="authorized" required className="mt-1 accent-[hsl(var(--primary))]"/>I am authorized to represent this church and publish the church information provided.</label><label className="flex gap-3 text-sm items-start"><input type="checkbox" name="terms" required className="mt-1 accent-[hsl(var(--primary))]"/><span>I accept the <Link href="/church-terms" target="_blank" className="text-primary underline">church listing terms</Link>, including the non-refundable fee where applicable, no renewal fees, no founding position and no referral credits.</span></label></CardContent></Card>
      {err&&<p role="alert" className="text-red-400">{err}</p>}
      <Button type="submit" disabled={busy} className="brand-gradient text-primary-foreground font-bold min-h-12 w-full">{busy?"Working…":choice==="paid"?"Continue to $29.99 Checkout":"Request Complimentary Listing"}</Button>
    </form>
  </main>;
}
export function ChurchDashboard(){
  const {user}=useAuth();
  const qc=useQueryClient();
  const {data:listings=[],isLoading,isError,refetch}=useQuery<Listing[]>({queryKey:["/api/churches/my",user?.id],queryFn:()=>request("GET","/api/churches/my"),enabled:!!user,staleTime:0,refetchInterval:15000});
  const [editing,setEditing]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);
  const [err,setErr]=useState("");
  const payment=new URLSearchParams(window.location.hash.split("?")[1]||"").get("payment");
  async function checkout(listingId:number){
    setBusy(true);setErr("");
    try{const r=await request("POST","/api/churches/"+listingId+"/checkout",{});window.location.assign(r.url);}catch(e){setErr(errorText(e));setBusy(false);}
  }
  async function save(e:FormEvent<HTMLFormElement>,listingId:number){e.preventDefault();setBusy(true);setErr("");try{await request("PUT","/api/churches/"+listingId,formData(e.currentTarget));await qc.invalidateQueries({queryKey:["/api/churches/my"]});await qc.invalidateQueries({queryKey:["/api/churches"]});setEditing(null);}catch(e){setErr(errorText(e));}finally{setBusy(false);}}
  if(!user)return <main className="max-w-xl mx-auto px-5 py-16"><h1 className="font-display text-3xl font-bold mb-4">Church dashboard</h1><p className="text-muted-foreground mb-5">Sign in to view the status of your church listing.</p><Link href="/login?redirect=/church-dashboard"><Button>Sign In</Button></Link></main>;
  return <main className="max-w-4xl mx-auto px-4 py-12">
    <div className="flex flex-wrap justify-between gap-3 items-center mb-6"><h1 className="font-display text-4xl font-bold">Your church listings</h1><Link href="/church-register"><Button variant="outline">Add a Church</Button></Link></div>
    {payment==="success"&&<p className="p-4 mb-4 border border-primary/40 rounded-md">Thank you. We are confirming your payment securely. Your listing becomes active after verification.</p>}
    {payment==="cancelled"&&<p className="p-4 mb-4 border rounded-md">Checkout was cancelled. You can resume payment from your church dashboard.</p>}
    {payment==="unavailable"&&<p className="p-4 mb-4 border rounded-md">Your registration is saved. Checkout could not open; please use the payment button below to retry.</p>}
    {err&&<p role="alert" className="text-red-400 mb-4">{err}</p>}
    {isLoading?<p>Loading…</p>:isError?<Button onClick={()=>refetch()}>Retry</Button>:!listings.length?<p className="text-muted-foreground">You have no church listings yet.</p>:listings.map(c=><Card className="mb-4" key={c.id}><CardContent className="p-6 space-y-4">
      <div className="flex flex-wrap justify-between gap-3 items-start"><div><h2 className="font-bold text-xl">{c.church_name}</h2><p className="text-sm text-muted-foreground">{c.address}, {c.city}, Arizona {c.zip}</p></div><span className="rounded-md bg-primary/10 text-primary text-sm px-3 py-2">{statusLabels[c.status||""]||c.status}</span></div>
      {c.status==="pending"&&<p className="text-muted-foreground text-sm">We will confirm your organizing role for the complimentary listing. No payment is due yet.</p>}
      {c.status==="approved"&&<div className="space-y-2"><p className="text-sm text-muted-foreground">The $29.99 lifetime listing fee is non-refundable except where required by law or the applicable covered exceptions in our refund policy.</p><Button disabled={busy} onClick={()=>checkout(c.id)} className="brand-gradient text-primary-foreground">Pay $29.99 Once</Button></div>}
      {["active_paid","active_complimentary"].includes(c.status||"")&&<p className="text-sm text-muted-foreground">Your church appears in the public directory. No annual renewals or referral credits.</p>}
      {["pending","approved","active_paid","active_complimentary"].includes(c.status||"")&&<Button variant="outline" onClick={()=>setEditing(editing===c.id?null:c.id)}>{editing===c.id?"Cancel Editing":"Edit Contact & Service Details"}</Button>}
      {editing===c.id&&<form className="space-y-4 pt-3 border-t" onSubmit={e=>save(e,c.id)}>{editableFields.map(([name,label,required])=><Field key={name} name={name} label={label} required={required} value={c[name]}/>)}<Description value={c.description}/><Button type="submit" disabled={busy}>Save Changes</Button></form>}
    </CardContent></Card>)}
    <p className="text-sm text-muted-foreground mt-5">For changes to church name or location, contact <a href="mailto:contact@cornerstonedirectory.com" className="text-primary underline">contact@cornerstonedirectory.com</a>.</p>
  </main>;
}
export function ChurchAdmin(){
  const {user}=useAuth();const qc=useQueryClient();const [busy,setBusy]=useState(false);const [err,setErr]=useState("");
  const {data:listings=[],isLoading,isError,refetch}=useQuery<Listing[]>({queryKey:["/api/admin/churches",user?.id],queryFn:()=>request("GET","/api/admin/churches"),enabled:user?.role==="admin",staleTime:0});
  async function review(c:Listing,action:string){
    const wording=action==="remove_listing"?"Remove this listing from the public directory? The payment record will be retained.":action==="grant_complimentary"?"Grant this verified organizing church a complimentary lifetime listing?":action==="approve_paid"?"Offer this church the standard $29.99 listing instead?":"Decline this complimentary request?";
    if(!window.confirm(wording))return;
    setBusy(true);setErr("");try{await request("POST","/api/admin/churches/"+c.id+"/review",{action});await qc.invalidateQueries({queryKey:["/api/admin/churches"]});await qc.invalidateQueries({queryKey:["/api/churches"]});}catch(e){setErr(errorText(e));}finally{setBusy(false);}
  }
  if(user?.role!=="admin")return <main className="max-w-xl mx-auto p-10"><h1 className="text-xl font-bold">Administrator access required</h1><Link href="/login?redirect=/admin/churches" className="text-primary underline">Sign in</Link></main>;
  return <main className="max-w-5xl mx-auto px-4 py-10"><Link href="/admin" className="text-primary text-sm">Back to Admin</Link><h1 className="font-display text-4xl font-bold my-4">Church listings</h1><p className="text-muted-foreground mb-6">Participating churches activate automatically after payment. Review only complimentary requests from organizing churches, and remove invalid listings if necessary.</p>{err&&<p role="alert" className="text-red-400">{err}</p>}
    {isLoading?<p>Loading…</p>:isError?<Button onClick={()=>refetch()}>Retry</Button>:!listings.length?<p>No listings.</p>:listings.map(c=><Card key={c.id} className="mb-4"><CardContent className="p-6 space-y-3"><h2 className="font-bold text-xl">{c.church_name}</h2><p>{c.pastor_name} · {c.city}, AZ</p><p className="text-muted-foreground text-sm">{c.address} {c.zip}</p><p className="text-sm whitespace-pre-line">{c.participation}</p><p className="text-primary text-sm">{statusLabels[c.status||""]||c.status}</p>
      {c.status==="pending"&&<div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>review(c,"approve_paid")}>Offer $29.99 Instead</Button><Button variant="outline" disabled={busy} onClick={()=>review(c,"grant_complimentary")}>Grant Complimentary</Button><Button variant="destructive" disabled={busy} onClick={()=>review(c,"decline")}>Decline Request</Button></div>}
      {["active_paid","active_complimentary"].includes(c.status||"")&&<Button variant="destructive" disabled={busy} onClick={()=>review(c,"remove_listing")}>Remove Listing</Button>}
      {c.account_email&&<a className="text-primary underline text-sm" href={"mailto:"+c.account_email+"?subject="+encodeURIComponent("Cornerstone Directory — Church listing update")+"&body="+encodeURIComponent("Hello,\n\nYour church listing status: "+(statusLabels[c.status||""]||c.status)+".\n\nManage your listing at "+window.location.origin+"/#/church-dashboard.\n\nCornerstone Directory")}>Email church representative</a>}
    </CardContent></Card>)}
  </main>;
}
export function ChurchTerms(){
  return <main className="max-w-3xl mx-auto px-5 py-12 space-y-5"><ShieldCheck className="w-8 h-8 text-primary"/><h1 className="font-display font-bold text-4xl">Church listing terms</h1><p className="text-muted-foreground">Arizona Church Initiative · Cornerstone Directory LLC</p>
    <h2 className="text-xl font-bold">Eligibility and representation</h2><p>Participating Arizona churches may register by confirming their participation in Awake AZ. The representative must have authority to act for the church, provide accurate information, and authorize publication. Cornerstone Directory may verify eligibility when necessary and remove invalid listings. This initiative is not an official Awake AZ endorsement.</p>
    <h2 className="text-xl font-bold">Lifetime listing</h2><p>The standard price is $29.99 in US dollars, payable once at checkout. Paid listings activate automatically after secure payment confirmation. There are no annual renewals. Organizing churches may request complimentary access, subject to administrator confirmation. Lifetime means as long as Cornerstone Directory operates and the listing remains in good standing. This listing does not include a business membership, a founding member position or referral credits.</p>
    <h2 className="text-xl font-bold">Information and conduct</h2><p>Church representatives may update public contact and service information. The church account email and participation details are used for administration, not displayed publicly. Representatives must keep published information accurate, respect others, and use only materials they have permission to publish.</p>
    <h2 className="text-xl font-bold">Refunds and support</h2><p>The one-time $29.99 church listing fee is final and non-refundable, except where required by applicable law or the covered exceptions in Section 6 of the Cornerstone Directory refund policy. There is no voluntary refund window. A full refund deactivates the listing. Complimentary listings have no monetary refund value. Contact <a href="mailto:contact@cornerstonedirectory.com" className="text-primary underline">contact@cornerstonedirectory.com</a> for assistance.</p>
  </main>;
}
