import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { referralPath, useReferralLinkParams } from "../lib/referral-link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import {
  ArrowRight, Users, BookOpen, Star, Shield, Globe, Gift,
  TrendingUp, Award, Heart, Church, Volume2
} from "lucide-react";

export default function Home() {
  const { referralCode } = useReferralLinkParams();
  const membershipHref = referralPath("/membership", referralCode);
  const [autoPlayEnabled] = useState(() => typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const introVideoRef = useRef<HTMLVideoElement>(null);
  const manualPlaybackRef = useRef(false);
  const [playbackNotice, setPlaybackNotice] = useState("");

  useEffect(() => {
    const video = introVideoRef.current;
    if (!video || !autoPlayEnabled) return;

    let cancelled = false;
    // Try audible autoplay; if the browser requires a tap, preserve visual autoplay.
    video.muted = false;
    void video.play().catch(() => {
      if (cancelled || manualPlaybackRef.current) return;
      video.muted = true;
      void video.play().catch(() => {
        if (!cancelled && !manualPlaybackRef.current) {
          setPlaybackNotice("Tap Play with sound to watch the introduction.");
        }
      });
    });

    return () => { cancelled = true; };
  }, [autoPlayEnabled]);

  function playIntroWithSound() {
    const video = introVideoRef.current;
    if (!video) return;
    manualPlaybackRef.current = true;
    setPlaybackNotice("");
    video.currentTime = 0;
    video.muted = false;
    if (video.volume === 0) video.volume = 1;
    // Make play() part of the visitor's direct click so mobile browsers allow audio.
    void video.play().catch(() => {
      setPlaybackNotice("If playback does not begin, use the video's play and volume controls.");
    });
  }

  const { data: stats } = useQuery({ queryKey: ["/api/stats"], queryFn: () => apiRequest("GET", "/api/stats").then(r => r.json()) });
  const { data: founding } = useQuery({ queryKey: ["/api/founding-spots"], queryFn: () => apiRequest("GET", "/api/founding-spots").then(r => r.json()) });
  const { data: featuredPost } = useQuery({ queryKey: ["/api/posts/featured"], queryFn: () => apiRequest("GET", "/api/posts/featured").then(r => r.json()) });
  const { data: featuredProducts = [] } = useQuery({ queryKey: ["/api/products/featured"], queryFn: () => apiRequest("GET", "/api/products/featured").then(r => r.json()) });
  const { data: featuredBiz = [] } = useQuery({ queryKey: ["/api/businesses/featured"], queryFn: () => apiRequest("GET", "/api/businesses/featured").then(r => r.json()) });

  return (
    <div className="overflow-hidden">
      {/* ── CAMPAIGN VIDEO & FOUNDING MESSAGE ── */}
      <section className="hero-gradient section-glow relative px-3 sm:px-6 pt-4 sm:pt-6 pb-12 md:pb-16">
        <div className="relative max-w-5xl mx-auto">
          <div className="max-w-4xl mx-auto">
            <video
              ref={introVideoRef}
              className="block w-full aspect-video rounded-xl sm:rounded-2xl border border-primary/30 shadow-2xl shadow-black/25 bg-[#09182e]"
              controls
              autoPlay={autoPlayEnabled}
              playsInline
              preload="auto"
              poster="/kingdom-founder-poster.jpg"
              aria-label="What If the Kingdom Did Business Together? A 30-second introduction to Cornerstone Directory"
              data-testid="kingdom-intro-video"
            >
              <source src="/connected-kingdom-founder.mp4" type="video/mp4" />
              Your browser does not support video playback. <a href="/connected-kingdom-founder.mp4">Download the introduction.</a>
            </video>
            <div className="flex flex-wrap justify-center items-center mt-3 gap-3">
              <Button
                type="button"
                size="lg"
                className="brand-gradient text-primary-foreground font-bold min-h-11"
                onClick={playIntroWithSound}
                data-testid="btn-play-intro-sound"
              >
                <Volume2 aria-hidden="true" />
                Play with sound
              </Button>
              <Link href={membershipHref}>
                <Button type="button" size="lg" variant="outline" className="border-primary/60 text-primary font-bold min-h-11" data-testid="btn-intro-join">
                  Join the Network <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
              </Link>
              {playbackNotice && (
                <p className="w-full text-muted-foreground text-sm text-center" role="status">{playbackNotice}</p>
              )}
            </div>
          </div>
          <div className="max-w-3xl mx-auto text-center mt-8 sm:mt-10">
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black leading-tight text-foreground mb-5" data-testid="heading-hero">
              Every Great Movement <span className="gold-text font-display italic">Has a Beginning.</span>
            </h1>
            <p className="text-muted-foreground text-base sm:text-lg leading-relaxed mb-4">
              We're building a nationwide community of Christian businesses, churches and Kingdom entrepreneurs — one connection at a time.
            </p>
            <p className="text-muted-foreground text-base sm:text-lg leading-relaxed mb-5">
              Rather than waiting for thousands of others to join, become one of the people who helped lay the foundation.
            </p>
            <p className="text-foreground text-lg sm:text-xl font-bold leading-snug">
              Don't just join the Kingdom community. <span className="gold-text">Help build it.</span>
            </p>
          </div>

          <div className="mt-8 sm:mt-10 max-w-3xl mx-auto rounded-2xl border border-primary/25 bg-card/50 px-4 sm:px-8 py-6" aria-label="Our journey so far">
            <h2 className="text-lg font-semibold text-center mb-5">Our Journey So Far</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-6">
              {[
                { label: "Members", value: stats?.memberCount, icon: Users },
                { label: "Businesses", value: stats?.businessCount, icon: Globe },
                { label: "Resources", value: stats?.productCount, icon: BookOpen },
                { label: "Blog Posts", value: stats?.postCount, icon: Star },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="text-center" data-testid={`stat-${label.toLowerCase()}`}>
                  <Icon className="w-5 h-5 text-primary mx-auto mb-2" />
                  <div className="text-3xl font-black gold-text tabular-nums">{value ?? "—"}</div>
                  <div className="text-sm text-muted-foreground font-medium mt-1">{label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 text-center">
            <h2 className="text-xl sm:text-2xl font-bold mb-4">{founding?.isFull === false ? "Become a Founding Member Today." : "Become a Member Today."}</h2>
            <div className="grid sm:grid-cols-2 gap-3 max-w-xl mx-auto" aria-label="Get started">
              <Link href={membershipHref}>
                <Button size="lg" className="brand-gradient text-primary-foreground font-bold w-full h-auto min-h-12 whitespace-normal py-3" data-testid="btn-hero-join">List Your Business</Button>
              </Link>
              <Link href={referralPath("/membership?church=1", referralCode)}>
                <Button size="lg" variant="outline" className="font-bold border-primary/50 w-full h-auto min-h-12 whitespace-normal py-3" data-testid="btn-hero-church">List Your Church</Button>
              </Link>
              <Link href="/directory">
                <Button size="lg" variant="ghost" className="font-semibold w-full h-auto min-h-11 whitespace-normal" data-testid="btn-hero-browse">Browse Directory</Button>
              </Link>
              <Link href="/churches">
                <Button size="lg" variant="ghost" className="font-semibold w-full h-auto min-h-11 whitespace-normal">Browse Churches</Button>
              </Link>
            </div>
            <p className="verse-block text-sm max-w-lg mx-auto text-center mt-6">
              "The stone the builders rejected has become the cornerstone." — Psalm 118:22
            </p>
          </div>
        </div>
      </section>

      {/* ── WHY LIST WITH US ── */}
      <section className="py-16 md:py-20 px-4 sm:px-6 bg-card">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-black text-foreground mb-3">Faith. Visibility. Community.</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Give people a way to discover your business, church or ministry and connect with the communities you serve.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { icon: Heart, title: "Find a Faith-Aligned Audience", desc: "Make your listing discoverable to people who want to support Christian-owned businesses and faith-based organizations." },
              { icon: Globe, title: "Local and National Reach", desc: "Connect with visitors using location, category and keyword searches." },
              { icon: Church, title: "Churches and Ministries", desc: "Pastors and ministry leaders can create a regular directory listing in the Ministry & Nonprofit category." },
              { icon: TrendingUp, title: "More Than a Listing", desc: "Membership provides access to resources, the member network and tools for growing your presence." },
              { icon: Gift, title: "Referral Program", desc: "Founding Members can earn cash rewards, and Annual Members can earn renewal credits, for qualifying paid referrals." },
              { icon: Award, title: "Founding Member Legacy", desc: "Discover the founding membership option while spots remain and help build the directory from the beginning." },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="p-6 rounded-xl border border-border bg-background">
                <div className="w-11 h-11 brand-gradient rounded-xl flex items-center justify-center mb-4"><Icon className="w-5 h-5 text-primary-foreground" /></div>
                <h3 className="font-bold text-base mb-2 text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-8">
            <Link href={membershipHref}><Button size="lg" className="brand-gradient text-primary-foreground font-bold">View Membership Details & Pricing</Button></Link>
          </div>
        </div>
      </section>

      {/* ── FEATURED BLOG ── */}
      {featuredPost && !featuredPost.error && (
        <section className="py-20 px-4 sm:px-6 bg-card">
          <div className="max-w-5xl mx-auto">
            <div className="flex justify-between items-center mb-8">
              <h2 className="text-2xl font-black">Featured Insight</h2>
              <Link href="/blog"><span className="text-sm text-primary hover:underline cursor-pointer flex items-center gap-1">All posts <ArrowRight className="w-3.5 h-3.5" /></span></Link>
            </div>
            <Link href={`/blog/${featuredPost.slug}`}>
              <div className="group rounded-2xl overflow-hidden border border-border hover:border-primary/40 transition-colors cursor-pointer" data-testid="card-featured-post">
                <div className="md:flex">
                  {featuredPost.imageUrl && (
                    <div className="md:w-2/5 h-48 md:h-auto overflow-hidden">
                      <img src={featuredPost.imageUrl} alt={featuredPost.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    </div>
                  )}
                  <div className="p-8 md:w-3/5 flex flex-col justify-center">
                    <Badge variant="outline" className="w-fit mb-3 text-xs">{featuredPost.category}</Badge>
                    <h3 className="text-xl font-black text-foreground mb-3 group-hover:text-primary transition-colors leading-snug">{featuredPost.title}</h3>
                    <p className="text-muted-foreground text-sm leading-relaxed mb-4">{featuredPost.excerpt}</p>
                    <span className="text-primary text-sm font-semibold flex items-center gap-1">Read more <ArrowRight className="w-3.5 h-3.5" /></span>
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </section>
      )}

      {/* ── FEATURED PRODUCTS ── */}
      {featuredProducts.length > 0 && (
        <section className="py-20 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto">
            <div className="flex justify-between items-center mb-8">
              <h2 className="text-2xl font-black">Resources & Tools</h2>
              <Link href="/store"><span className="text-sm text-primary hover:underline cursor-pointer flex items-center gap-1">View all <ArrowRight className="w-3.5 h-3.5" /></span></Link>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredProducts.slice(0, 3).map((p: any) => (
                <Link key={p.id} href="/store">
                  <Card className="card-hover cursor-pointer h-full" data-testid={`card-product-${p.id}`}>
                    {p.imageUrl && (
                      <div className="aspect-video overflow-hidden rounded-t-lg">
                        <img src={p.imageUrl} alt={p.title} className="w-full h-full object-cover" />
                      </div>
                    )}
                    <CardContent className="p-4">
                      <Badge variant="outline" className="text-xs mb-2">{p.category}</Badge>
                      <h3 className="font-bold text-sm text-foreground mb-1 leading-snug">{p.title}</h3>
                      <p className="text-xs text-muted-foreground line-clamp-2 mb-3">{p.description}</p>
                      <div className="flex items-center justify-between">
                        <span className="font-black text-primary text-base">${p.price.toFixed(2)}</span>
                        <Button size="sm" variant="outline" className="text-xs h-7">View</Button>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── FEATURED DIRECTORY ── */}
      {featuredBiz.length > 0 && (
        <section className="py-20 px-4 sm:px-6 bg-card">
          <div className="max-w-5xl mx-auto">
            <div className="flex justify-between items-center mb-8">
              <h2 className="text-2xl font-black">Featured Faith-Based Businesses</h2>
              <Link href="/directory"><span className="text-sm text-primary hover:underline cursor-pointer flex items-center gap-1">Browse all <ArrowRight className="w-3.5 h-3.5" /></span></Link>
            </div>
            <div className="grid sm:grid-cols-3 gap-5">
              {featuredBiz.slice(0, 3).map((b: any) => (
                <Card key={b.id} className="card-hover" data-testid={`card-business-${b.id}`}>
                  <CardContent className="p-5">
                    <div className="flex items-start gap-3 mb-3">
                      <div className="w-10 h-10 brand-gradient rounded-lg flex items-center justify-center text-sm font-black text-primary-foreground flex-shrink-0">
                        {b.businessName[0]}
                      </div>
                      <div>
                        <h3 className="font-bold text-sm leading-snug">{b.businessName}</h3>
                        <span className="text-xs text-muted-foreground">{b.city ? `${b.city}, ` : ""}{b.state}{b.isNationwide ? " · Nationwide" : ""}</span>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-xs mb-2">{b.category}</Badge>
                    <p className="text-xs text-muted-foreground line-clamp-2">{b.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── WHY THIS EXISTS ── */}
      <section className="py-20 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-black mb-3">Built on a Simple Idea</h2>
            <p className="text-muted-foreground max-w-lg mx-auto">
              Christians should support each other. When believers choose to do business with fellow believers, everyone grows — spiritually and financially.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { icon: Shield, title: "Trusted Businesses", desc: "Faith-aligned business owners you can trust, refer, and confidently recommend to your church and community." },
              { icon: Users, title: "Find & Be Found", desc: "Customers searching for a Christian contractor, accountant, or consultant will find you — not a secular directory." },
              { icon: BookOpen, title: "Rooted in Scripture", desc: "Content, resources, and community built on Biblical principles for the marketplace." },
              { icon: Gift, title: "Referral Program", desc: "Introduce others to Cornerstone Directory and discover the referral benefits available to members." },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="text-center p-6 rounded-xl border border-border hover:border-primary/30 transition-colors">
                <div className="w-12 h-12 brand-gradient rounded-xl flex items-center justify-center mx-auto mb-4">
                  <Icon className="w-5 h-5 text-primary-foreground" />
                </div>
                <h3 className="font-bold text-sm mb-2">{title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── BOTTOM CTA ── */}
      <section className="py-20 px-4 sm:px-6 bg-card">
        <div className="max-w-3xl mx-auto text-center">
          <div className="p-10 rounded-3xl border border-primary/20 bg-background relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent" />
            <div className="relative">
              <h2 className="text-3xl font-black mb-4">Ready to Build Your Legacy?</h2>
              <p className="text-muted-foreground mb-8 max-w-md mx-auto leading-relaxed">
                Join a growing community of Christian entrepreneurs building businesses that honor God and serve their communities.
              </p>
              <Link href={membershipHref}>
                <Button size="lg" className="brand-gradient text-primary-foreground font-black text-base px-10 h-12 shine-btn" data-testid="btn-cta-join">
                  View Membership Details <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}
