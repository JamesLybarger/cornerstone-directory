import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation } from "wouter";
import { useReferralLinkParams, referralPath, clearReferralLink } from "../lib/referral-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "../contexts/AuthContext";
import { useQuery, useMutation } from "@tanstack/react-query";
import { CheckCircle, UserPlus, Star, Gift, CreditCard, Loader2, Eye, EyeOff } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];

export default function Register() {
  const [step, setStep] = useState<"form" | "redirecting">("form");
  const [showPassword, setShowPassword] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [createdUser, setCreatedUser] = useState<{ id: number; tier: string; referralCode: string } | null>(null);
  const [joining, setJoining] = useState(false);
  const { referralCode: prefillCode, isFreeSignup } = useReferralLinkParams();
  const { register: reg, handleSubmit, setValue } = useForm<Record<string, any>>({ defaultValues: { referralCode: prefillCode } });
  const { register: authRegister, isLoading, isInitializing, user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  // Update the form if a different referral link opens on the same route.
  useEffect(() => { setValue("referralCode", prefillCode); }, [prefillCode, setValue]);

  const { data: founding } = useQuery({
    queryKey: ["/api/founding-spots"],
    queryFn: () => apiRequest("GET", "/api/founding-spots").then(r => r.json()),
  });

  const spotsLeft = founding?.remaining ?? "…";
  const isFull = founding?.isFull ?? false;

  // Stripe checkout mutation
  const checkoutMutation = useMutation({
    mutationFn: async ({ referralCode }: { referralCode: string }) => {
      const res = await apiRequest("POST", "/api/stripe/create-checkout", { referralCode });
      const data = await res.json();
      // Surface server error messages properly
      if (!res.ok || data.error) {
        throw new Error(data.error || `Server error ${res.status}`);
      }
      return data;
    },
    onSuccess: (data) => {
      if (data.url) {
        setCheckoutUrl(data.url);
        // Use window.top to break out of iframe if embedded, fallback to window.location
        try {
          if (window.top && window.top !== window) {
            window.top.location.href = data.url;
          } else {
            window.location.href = data.url;
          }
        } catch {
          window.open(data.url, "_blank");
        }
      } else {
        toast({ title: "Checkout error", description: "No checkout URL returned.", variant: "destructive" });
      }
    },
    onError: (err: any) => {
      toast({
        title: "Checkout failed",
        description: err.message,
        variant: "destructive",
        duration: 10000,
      });
      setStep("form");
    },
  });

  const onSubmit = async (data: any) => {
    if (user || isInitializing || joining) return;
    setJoining(true);
    try {
      const result = await authRegister(data);
      // The registration request has claimed attribution on the server, if eligible.
      clearReferralLink();
      setCreatedUser({ id: result.user?.id, tier: result.tier, referralCode: data.referralCode || "" });
      if (isFreeSignup) {
        // Skip Stripe — go straight to marketplace
        setLocation("/marketplace");
        return;
      }
      setStep("redirecting");
      // Launch Stripe checkout
      checkoutMutation.mutate({ referralCode: data.referralCode || "" });
    } catch (err: any) {
      toast({ title: "Registration failed", description: err.message, variant: "destructive" });
    } finally {
      setJoining(false);
    }
  };

  // Redirecting state — account created, going to Stripe
  if (step === "redirecting") {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-16 text-center">
        <div className="max-w-md">
          <div className="w-16 h-16 brand-gradient rounded-full flex items-center justify-center mx-auto mb-6">
            <CreditCard className="w-8 h-8 text-primary-foreground" />
          </div>
          <h2 className="text-2xl font-black mb-2">Account Created!</h2>
          <p className="text-muted-foreground mb-6">
            Taking you to secure checkout to complete your{" "}
            <strong className="text-foreground">
              {createdUser?.tier === "founding" ? "Founding Member ($59.99 lifetime)" : "Annual Member ($59.99/year)"}
            </strong>{" "}
            membership.
          </p>
          <div className="flex items-center justify-center gap-2 text-muted-foreground text-sm mb-6">
            <Loader2 className="w-4 h-4 animate-spin" />
            Redirecting to Stripe...
          </div>
          {checkoutUrl && (
            <div className="mt-2">
              <p className="text-xs text-muted-foreground mb-3">Not redirected automatically? Click below:</p>
              <a
                href={checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-black text-sm text-primary-foreground brand-gradient"
              >
                <CreditCard className="w-4 h-4" />
                Complete Payment on Stripe →
              </a>
            </div>
          )}
          <p className="text-xs text-muted-foreground mt-6">
            Powered by Stripe — your payment info is never stored on our servers.
          </p>
          <div className="mt-6 pt-4 border-t border-border">
            <Link href="/marketplace">
              <button className="text-xs text-muted-foreground underline hover:text-foreground">
                Skip for now — browse as free member
              </button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Every hook above runs regardless of authentication state. Never navigate
  // during rendering or interrupt a newly created account's checkout.
  if (isInitializing || joining) {
    return <div className="min-h-[60vh] flex items-center justify-center px-4 py-12" role="status">
      <Loader2 className="w-5 h-5 animate-spin mr-2" /> {joining ? "Creating your account…" : "Checking your account…"}
    </div>;
  }

  if (user) {
    const isFree = user.membershipTier === "free";
    const code = createdUser?.referralCode || prefillCode;
    return <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <Card className="max-w-md w-full">
        <CardContent className="p-6 text-center space-y-4">
          <h1 className="text-2xl font-black">You're already signed in</h1>
          <p className="text-muted-foreground text-sm">
            {isFree ? "Continue to membership options using your existing account." : "You already have a membership. Referral links are for prospective members."}
          </p>
          {isFree && code && <p className="text-sm">Referral code from this link: <strong>{code}</strong></p>}
          <Button className="w-full" onClick={() => setLocation(isFree ? referralPath("/membership", code) : "/dashboard")}>
            {isFree ? "Continue to Membership" : "Go to My Dashboard"}
          </Button>
          <p className="text-xs text-muted-foreground">To preview a referral link as a new visitor, open it in a private browser window while signed out.</p>
        </CardContent>
      </Card>
    </div>;
  }

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-12 h-12 brand-gradient rounded-xl flex items-center justify-center mx-auto mb-4">
            <UserPlus className="w-6 h-6 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-black mb-1">Join the Network</h1>
          <p className="text-sm text-muted-foreground">Connect with Christian entrepreneurs across America</p>
          <Link href="/founder-invite" className="inline-block mt-3 text-sm font-semibold text-primary underline">Have a complimentary Founder invitation? Redeem it here.</Link>
        </div>

        {/* Founding urgency */}
        {!isFull ? (
          <div className="mb-5 p-4 rounded-xl border border-primary/40 bg-primary/5 text-center">
            <p className="text-sm">
              <span className="gold-text font-black text-base">{spotsLeft} Founding spots left</span>
              <span className="text-foreground font-semibold"> — $59.99 lifetime access. </span>
              <span className="text-muted-foreground">No renewals, ever.</span>
            </p>
          </div>
        ) : (
          <div className="mb-5 p-4 rounded-xl border border-border bg-card text-center text-sm text-muted-foreground">
            Founding spots are full. Annual membership: <strong className="text-foreground">$59.99/year</strong>
          </div>
        )}

        <Card>
          <CardContent className="p-6">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>First Name *</Label>
                  <Input {...reg("firstName", { required: true })} placeholder="John" data-testid="input-first-name" />
                </div>
                <div>
                  <Label>Last Name *</Label>
                  <Input {...reg("lastName", { required: true })} placeholder="Smith" data-testid="input-last-name" />
                </div>
              </div>
              <div>
                <Label>Email *</Label>
                <Input {...reg("email", { required: true })} type="email" placeholder="you@example.com" data-testid="input-email" />
              </div>
              <div>
                <Label>Password *</Label>
                <div className="relative">
                  <Input {...reg("password", { required: true, minLength: 6 })} type={showPassword ? "text" : "password"} placeholder="Min. 6 characters" data-testid="input-password" className="pr-10" />
                  <button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" tabIndex={-1} data-testid="btn-toggle-password">
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <Label>Business Name</Label>
                <Input {...reg("businessName")} placeholder="Your business (optional)" data-testid="input-business-name" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>City</Label>
                  <Input {...reg("city")} placeholder="City" data-testid="input-city" />
                </div>
                <div>
                  <Label>State</Label>
                  <Select onValueChange={(v) => setValue("state", v)}>
                    <SelectTrigger data-testid="select-state">
                      <SelectValue placeholder="State" />
                    </SelectTrigger>
                    <SelectContent>
                      {US_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="referral-code">Referral Code <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input
                  {...reg("referralCode")}
                  id="referral-code"
                  placeholder="e.g. JOHN42"
                  data-testid="input-referral-code"
                />
                <p className="text-xs text-muted-foreground mt-1">{prefillCode ? "Referral code filled in from your invitation link." : "Have a friend’s referral code? Enter it here."}</p>
              </div>

              {/* Stripe notice */}
              <div className="flex items-start gap-2 p-3 rounded-lg bg-card border border-border text-xs text-muted-foreground">
                <CreditCard className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
                <span>
                  After creating your account, you'll be taken to <strong className="text-foreground">Stripe's secure checkout</strong> to complete payment. We never store your card details.
                </span>
              </div>

              <Button
                type="submit"
                className="w-full brand-gradient text-primary-foreground font-black shine-btn h-11"
                disabled={isLoading || checkoutMutation.isPending}
                data-testid="btn-submit-register"
              >
                {isLoading || checkoutMutation.isPending
                  ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Processing...</>
                  : isFreeSignup ? "Create Free Account →" : `Join for ${isFull ? "$59.99/yr" : "$59.99 Lifetime"} →`}
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                {isFreeSignup ? "Free access — browse the directory and marketplace." : "Membership tier assigned based on spot availability at checkout."}
              </p>
            </form>
            <div className="mt-4 text-center text-sm text-muted-foreground">
              Already a member?{" "}
              <Link href="/login"><span className="text-primary hover:underline cursor-pointer font-semibold">Sign In</span></Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
