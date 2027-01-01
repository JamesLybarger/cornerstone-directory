import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { apiRequest } from "@/lib/queryClient";
import { Link, useLocation, useSearch } from "wouter";
import { useAuth } from "../contexts/AuthContext";
import ReferralRewardsPanel, { useReferralRewards, money } from "./ReferralRewardsPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ShoppingBag, BookOpen, CheckCircle, ArrowRight, Lock, Gift, Copy, DollarSign, PartyPopper, Users, Building2, Pencil } from "lucide-react";

export default function Dashboard() {
  const { user, logout, refreshUser } = useAuth();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const paymentStatus = new URLSearchParams(search).get("payment");
  const { toast } = useToast();

  // Re-fetch user after successful membership payment so tier updates immediately
  useEffect(() => {
    if (paymentStatus === "success") {
      // Poll a few times to give the webhook time to update the DB
      const poll = async () => {
        for (let i = 0; i < 5; i++) {
          await new Promise(r => setTimeout(r, 2000));
          await refreshUser();
        }
      };
      poll();
    }
  }, [paymentStatus]);

  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ["/api/orders/user", user?.id],
    queryFn: () => apiRequest("GET", `/api/orders/user/${user?.id}`).then(r => r.json()),
    enabled: !!user,
  });

  const {data:referralData,isLoading:referralLoading,isError:referralError}=useReferralRewards(user);

  const { data: myBusiness } = useQuery({
    queryKey: ["/api/businesses/my", user?.id],
    queryFn: async () => {
      try {
        const res = await fetch(`/api/businesses/my/${user?.id}`);
        if (!res.ok) return null;
        return res.json();
      } catch {
        return null;
      }
    },
    enabled: !!user && user?.membershipTier !== "free",
    retry: false,
  });

  if (!user) return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 text-center">
      <div>
        <Lock className="w-10 h-10 text-muted-foreground mx-auto mb-4" />
        <h2 className="text-xl font-black mb-2">Sign in to view your dashboard</h2>
        <p className="text-muted-foreground mb-6 text-sm">Your personalized faith business hub.</p>
        <div className="flex gap-3 justify-center">
          <Link href="/login"><Button className="brand-gradient text-primary-foreground font-bold">Sign In</Button></Link>
          <Link href="/register"><Button variant="outline">Join Now</Button></Link>
        </div>
      </div>
    </div>
  );

  const tierLabels: Record<string, string> = {
    founding: "Founding Member",
    annual: "Annual Member",
    free: "Free Member",
  };
  const tierBadge: Record<string, string> = {
    founding: "badge-founding",
    annual: "badge-annual",
    free: "badge-free",
  };

  const isPaid = user.membershipTier !== "free";

  const availableReferralCents=referralData?.amounts.available ?? 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16">
      {/* Payment success banner */}
      {paymentStatus === "success" && (
        <div className="mb-8 p-5 rounded-xl border border-primary/40 bg-primary/5 flex items-start gap-4">
          <div className="w-10 h-10 brand-gradient rounded-full flex items-center justify-center shrink-0">
            <PartyPopper className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <p className="font-black text-foreground text-base mb-0.5">{isPaid?"Payment confirmed — welcome to Cornerstone Directory!":"Payment is processing"}</p>
            <p className="text-sm text-muted-foreground">
              {isPaid ? <>Your <strong className="text-foreground">{user.membershipTier === "founding" ? "Founding Member (Lifetime)" : "Annual Member"}</strong> access is active. Share your referral link to earn $4.99 in {user.membershipTier==="founding"?"cash rewards":"renewal credit"} per qualifying paid referral.</> : "Your membership activates after Stripe confirms payment."}
            </p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-10">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 brand-gradient rounded-xl flex items-center justify-center text-base font-black text-primary-foreground">
              {user.firstName[0]}{user.lastName[0]}
            </div>
            <div>
              <h1 className="text-2xl font-black leading-none" data-testid="heading-dashboard">
                Welcome, {user.firstName}!
              </h1>
              <span className={`badge-tier ${tierBadge[user.membershipTier] || "badge-free"} mt-1`}>
                {tierLabels[user.membershipTier] || "Member"}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {user.membershipTier === "founding"
              ? "Lifetime access — you never pay again."
              : user.membershipTier === "annual"
              ? "Annual membership — $59.99/yr; approved credits are recorded in your referral dashboard."
              : "Free access — browse the directory and read content."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isPaid && (
            <Link href="/list-business">
              <Button
                size="sm"
                className="brand-gradient text-primary-foreground font-bold shine-btn"
                data-testid="btn-list-business"
              >
                {myBusiness
                  ? <><Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit Listing</>  
                  : <><Building2 className="w-3.5 h-3.5 mr-1.5" /> List Your Business</>
                }
              </Button>
            </Link>
          )}
          <Button variant="outline" size="sm" onClick={() => { logout(); setLocation("/"); }} data-testid="btn-logout">
            Sign Out
          </Button>
        </div>
      </div>

      {/* Upgrade prompt for free members */}
      {!isPaid && (
        <div className="mb-8 p-5 rounded-2xl border border-primary/30 bg-card flex items-start gap-4">
          <div className="w-10 h-10 brand-gradient rounded-xl flex items-center justify-center flex-shrink-0">
            <Users className="w-5 h-5 text-primary-foreground" />
          </div>
          <div>
            <h3 className="font-bold text-sm mb-1">Upgrade to list your business</h3>
            <p className="text-sm text-muted-foreground mb-3">Business members can list their business, unlock premium resources, and earn qualifying referral rewards.</p>
            <Button
              size="sm"
              className="brand-gradient text-primary-foreground font-bold shine-btn"
              onClick={() => {
                window.location.hash = "/membership";
              }}
            >
              Become a Member
            </Button>
          </div>
        </div>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Purchases", value: orders.length, icon: ShoppingBag, href: "/store" },
          { label: "Referrals", value: referralData?.count ?? 0, icon: Gift, href: "#" },
          { label: isPaid ? (user.membershipTier==="founding"?"Available earnings":"Available credit") : "Tier", value: isPaid ? money(availableReferralCents) : "Free", icon: DollarSign, href: "#" },
          { label: "Resources", value: "Unlocked", icon: BookOpen, href: "/resources" },
        ].map(({ label, value, icon: Icon, href }) => (
          <Link key={label} href={href}>
            <Card className="card-hover cursor-pointer" data-testid={`stat-card-${label.toLowerCase()}`}>
              <CardContent className="p-4 flex items-center gap-3">
                <div className="w-9 h-9 brand-gradient rounded-lg flex items-center justify-center flex-shrink-0">
                  <Icon className="w-4 h-4 text-primary-foreground" />
                </div>
                <div>
                  <div className="text-lg font-black">{value}</div>
                  <div className="text-xs text-muted-foreground">{label}</div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Tabs */}
      <Tabs defaultValue={isPaid ? "referrals" : "profile"}>
        <TabsList className="mb-6 flex-wrap">
          {isPaid && <TabsTrigger value="referrals" data-testid="tab-referrals">Referrals & {user.membershipTier==="founding"?"Earnings":"Credits"}</TabsTrigger>}
          <TabsTrigger value="orders" data-testid="tab-orders">Purchases</TabsTrigger>
          <TabsTrigger value="profile" data-testid="tab-profile">Profile</TabsTrigger>
        </TabsList>

        {/* REFERRALS TAB */}
        {isPaid && (
          <TabsContent value="referrals">
            <ReferralRewardsPanel user={user} summary={referralData} loading={referralLoading} failed={referralError}/>
          </TabsContent>
        )}

        {/* ORDERS TAB */}
        <TabsContent value="orders">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-black">Purchased Resources</h2>
            <Link href="/store">
              <Button size="sm" variant="outline" data-testid="btn-browse-store">Browse Store <ArrowRight className="ml-1.5 w-3.5 h-3.5" /></Button>
            </Link>
          </div>
          {ordersLoading ? <Skeleton className="h-32 rounded-xl" /> : orders.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-border rounded-xl">
              <ShoppingBag className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">No purchases yet.</p>
              <Link href="/store"><Button size="sm" variant="outline" className="mt-4">Visit the Store</Button></Link>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((o: any) => (
                <Card key={o.id} data-testid={`order-${o.id}`}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <ShoppingBag className="w-4 h-4 text-primary" />
                      <div>
                        <p className="font-bold text-sm">Order #{o.id}</p>
                        <p className="text-xs text-muted-foreground">{new Date(o.createdAt).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-black text-primary text-sm">${o.amount.toFixed(2)}</span>
                      <Badge variant="outline" className="capitalize text-xs">{o.status}</Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* PROFILE TAB */}
        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle className="font-black text-base">Profile Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: "First Name", value: user.firstName },
                  { label: "Last Name", value: user.lastName },
                  { label: "Email", value: user.email },
                  { label: "Business", value: user.businessName || "—" },
                  { label: "Location", value: user.city && user.state ? `${user.city}, ${user.state}` : user.state || "—" },
                  { label: "Membership", value: tierLabels[user.membershipTier] || user.membershipTier },
                  { label: "Referral Code", value: user.referralCode || "—" },
                ].map(({ label, value }) => (
                  <div key={label} data-testid={`profile-${label.toLowerCase().replace(/\s/g, '-')}`}>
                    <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
                    <p className="font-semibold text-sm">{value}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
