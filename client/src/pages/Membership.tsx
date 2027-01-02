import { useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "wouter";
import { useReferralLinkParams, referralRegistrationPath } from "../lib/referral-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Gift, Loader2 } from "lucide-react";

export default function Membership() {
  const { user } = useAuth();
  const { referralCode } = useReferralLinkParams();
  const churchIntent = new URLSearchParams(window.location.hash.split("?")[1] || "").get("church") === "1";
  const { toast } = useToast();
  const { data: founding } = useQuery({ queryKey: ["/api/founding-spots"], queryFn: () => apiRequest("GET", "/api/founding-spots").then(r => r.json()) });
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const spotsLeft = founding?.remaining ?? "…";
  const isFull = founding?.isFull ?? false;

  // For logged-in free members — trigger membership checkout directly
  const upgradeMutation = useMutation({
    mutationFn: async (referralCode: string) => {
      const res = await fetch("/api/stripe/create-checkout", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referralCode }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || `Error ${res.status}`);
      return data;
    },
    onSuccess: (data) => {
      if (data.url) window.location.href = data.url;
    },
    onError: (e: any) => toast({ title: "Checkout failed", description: e.message, variant: "destructive", duration: 10000 }),
  });

  const handlePlanClick = (tierName: string, freeLink?: string) => {
    const currentUser = user;
    if (tierName === "Free Access") {
      window.location.hash = freeLink || "/directory";
      return;
    }
    if (currentUser) {
      if (currentUser.membershipTier !== "free") {
        window.location.hash = "/list-business";
        return;
      }
      upgradeMutation.mutate(referralCode);
    } else {
      window.location.hash = referralRegistrationPath(referralCode);
    }
  };


  return (
    <div>
      <section className="hero-gradient px-4 sm:px-6 py-12 md:py-16 text-center">
        <div className="max-w-3xl mx-auto">
          <p className="text-sm font-semibold text-primary uppercase tracking-widest mb-3">Cornerstone Directory</p>
          <h1 className="text-4xl md:text-5xl font-black leading-tight mb-4">{churchIntent ? "List Your Church With Purpose." : "List With Purpose."}</h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">Reach people who want to support Christian-owned businesses, churches and ministries. Connect with the member community and access resources to build your presence.</p>
        </div>
      </section>
      {/* ── MEMBERSHIP TIERS ── */}
      <section id="membership-plans" className="py-12 md:py-16 px-4 sm:px-6 bg-card">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-black text-foreground mb-3">Membership Plans</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Paid members unlock the full platform — a directory listing, resources, and the member network.
              Free access lets anyone browse the directory and read our content.
            </p>
          </div>

          {user?.membershipTier === "free" && referralCode && <div className="mb-5 p-3 rounded-lg border border-primary/40 text-sm text-center">Referral code from your link: <strong>{referralCode}</strong></div>}

          <div id="church-listing" className="mb-8 p-5 rounded-xl border border-border bg-background">
            <h3 className="font-bold mb-1">Pastors and ministry leaders</h3>
            <p className="text-sm text-muted-foreground">Use the regular membership below. After registering, create your listing in the main directory and select the Ministry &amp; Nonprofit category.</p>
          </div>

          {!isFull && (
            <div className="mb-8 p-4 rounded-2xl border border-primary/40 bg-primary/5 text-center">
              <p className="text-sm font-semibold">
                <span className="gold-text font-black text-base">{spotsLeft}</span>
                <span className="text-foreground"> Founding Member spots remaining</span>
                <span className="text-muted-foreground"> — lock in lifetime access at $59.99. Never pay again.</span>
              </p>
            </div>
          )}

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                name: "Founding Member",
                price: "$59.99",
                period: "one-time lifetime",
                badgeClass: "badge-founding",
                desc: isFull ? "Founding spots are full." : `Only ${spotsLeft} spots left. Pay once — access forever.`,
                features: [
                  "Business, church or ministry listing",
                  "Full platform access",
                  "Blog & resources library",
                  "Full member network access",
                  "$4.99 cash reward per qualifying paid referral",
                  "Lifetime — no renewals ever",
                ],
                cta: isFull ? "Spots Full" : "Claim Founding Spot",
                highlight: !isFull,
                disabled: isFull,
              },
              {
                name: "Annual Member",
                price: "$59.99",
                period: "per year",
                badgeClass: "badge-annual",
                desc: "Full platform access, renewed each year. Earn $4.99 toward renewals for qualifying paid referrals.",
                features: [
                  "Business directory listing",
                  "Full platform access",
                  "Blog & resources library",
                  "Full member network access",
                  "$4.99 renewal credit per qualifying paid referral",
                  "Credits reviewed and applied toward renewal",
                ],
                cta: "Join Annual",
                highlight: isFull,
                disabled: false,
              },
              {
                name: "Free Access",
                price: "Free",
                period: "always free",
                badgeClass: "badge-free",
                desc: "Browse the Christian business directory and read blog content — no account required.",
                features: [
                  "Browse business directory",
                  "Read blog & devotionals",
                  "Public resources",
                  "No directory listing",
                  "No member network access",
                ],
                cta: "Browse Free",
                highlight: false,
                disabled: false,
                freeLink: "/directory",
              },
            ].map((tier) => (
              <Card key={tier.name} className={`card-hover relative flex flex-col ${tier.highlight ? "border-primary/50 shadow-lg shadow-primary/10" : ""}`} data-testid={`card-tier-${tier.name.toLowerCase().replace(/\s/g, '-')}`}>
                {tier.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="brand-gradient text-primary-foreground text-xs font-black px-4 py-1 rounded-full">BEST VALUE</span>
                  </div>
                )}
                <CardContent className="p-6 flex flex-col flex-1">
                  <span className={`badge-tier ${tier.badgeClass} mb-3`}>{tier.name}</span>
                  <div className="flex items-end gap-1 my-3">
                    <span className="text-3xl font-black text-foreground">{tier.price}</span>
                    <span className="text-muted-foreground text-sm mb-1">/{tier.period}</span>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{tier.desc}</p>
                  <ul className="space-y-2 mb-6 flex-1">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm text-foreground/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Button
                    className={`w-full font-bold ${tier.highlight ? "brand-gradient text-primary-foreground shine-btn" : ""}`}
                    variant={tier.highlight ? "default" : "outline"}
                    disabled={tier.disabled || upgradeMutation.isPending}
                    onClick={() => handlePlanClick(tier.name, (tier as any).freeLink)}
                  >
                    {upgradeMutation.isPending && tier.name !== "Free Access" ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing…</>
                    ) : tier.cta}
                  </Button>
                  {tier.name === "Free Access" && !user && <Link href={referralRegistrationPath(referralCode, true)} className="text-sm text-primary text-center underline mt-3">Create a free account</Link>}
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Referral callout */}
          <div className="mt-8 p-5 rounded-2xl border border-dashed border-primary/30 bg-primary/5 flex items-start gap-4">
            <div className="w-10 h-10 brand-gradient rounded-xl flex items-center justify-center flex-shrink-0">
              <Gift className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <p className="font-bold text-sm mb-1">Earn $4.99 for each qualifying paid membership referral</p>
              <p className="text-sm text-muted-foreground">
                Founding Members earn <strong className="text-foreground">$4.99 in cash rewards</strong> for each qualifying new paid business membership referred; Annual Members earn $4.99 in renewal credit. Earnings mature after 30 days, are subject to payment verification, and exclude free signups, complimentary enrollments, refunds and self-referrals. Founders may request payouts starting at $24.95; approved payouts are handled manually on a monthly schedule.
              </p>
            </div>
          </div>
        </div>
      </section>


      <section className="mx-auto max-w-3xl px-4 py-10 text-center">
        <h2 className="text-xl font-bold mb-3">Looking for a business or church?</h2>
        <p className="text-muted-foreground mb-6">Explore the directory without purchasing a membership.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/directory"><Button variant="outline">Browse Businesses</Button></Link>
          <Link href="/churches"><Button variant="outline">Browse Churches</Button></Link>
          <Link href="/"><Button variant="ghost">Back to Home</Button></Link>
        </div>
      </section>
    </div>
  );
}
