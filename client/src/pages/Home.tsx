import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import {
  ArrowRight, Users, BookOpen, Star, Shield, Globe, Gift,
  TrendingUp, Award, Heart, Church
} from "lucide-react";

export default function Home() {
  const { data: stats } = useQuery({ queryKey: ["/api/stats"], queryFn: () => apiRequest("GET", "/api/stats").then(r => r.json()) });
  const { data: featuredPost } = useQuery({ queryKey: ["/api/posts/featured"], queryFn: () => apiRequest("GET", "/api/posts/featured").then(r => r.json()) });
  const { data: featuredProducts = [] } = useQuery({ queryKey: ["/api/products/featured"], queryFn: () => apiRequest("GET", "/api/products/featured").then(r => r.json()) });
  const { data: featuredBiz = [] } = useQuery({ queryKey: ["/api/businesses/featured"], queryFn: () => apiRequest("GET", "/api/businesses/featured").then(r => r.json()) });

  return (
    <div className="overflow-hidden">
      {/* ── HERO ── */}
      <section className="hero-gradient section-glow relative px-4 sm:px-6 py-10 md:py-16 lg:py-20">
        <div className="relative max-w-7xl mx-auto">
          <div className="grid gap-8 lg:gap-12 lg:grid-cols-[1fr_1.08fr] items-center">
            <div>
              <p className="text-primary font-bold text-xs sm:text-sm tracking-widest uppercase mb-4">Faith · Business · Community</p>
              <h1 className="text-4xl sm:text-5xl xl:text-6xl font-black text-foreground leading-[1.08] mb-5" data-testid="heading-hero">
                What If the Kingdom<br className="hidden xl:block" /> <span className="gold-text font-display italic">Did Business Together?</span>
              </h1>
              <p className="text-muted-foreground text-base sm:text-lg max-w-xl mb-6 leading-relaxed">
                Connecting Christian-owned businesses, Kingdom entrepreneurs, churches and communities through faith, integrity and purpose.
              </p>
              <div className="grid sm:grid-cols-2 gap-3 max-w-xl" aria-label="Get started">
                <Link href="/directory">
                  <Button size="lg" className="brand-gradient text-primary-foreground font-bold w-full h-auto min-h-12 whitespace-normal py-3" data-testid="btn-hero-browse">Browse Directory</Button>
                </Link>
                <Link href="/churches">
                  <Button size="lg" variant="outline" className="font-bold w-full h-auto min-h-12 whitespace-normal py-3">Browse Churches</Button>
                </Link>
                <Link href="/membership">
                  <Button size="lg" variant="outline" className="font-bold w-full h-auto min-h-12 whitespace-normal py-3" data-testid="btn-hero-join">List Your Business</Button>
                </Link>
                <Link href="/membership?church=1">
                  <Button size="lg" variant="outline" className="font-bold w-full h-auto min-h-12 whitespace-normal py-3" data-testid="btn-hero-church">List Your Church</Button>
                </Link>
              </div>
              <p className="text-muted-foreground text-sm mt-4">Explore the directory, or view membership details before registering.</p>
            </div>
            <div className="min-w-0">
              <video
                className="block w-full aspect-video rounded-2xl border border-primary/30 shadow-2xl shadow-black/25 bg-[#09182e]"
                controls
                playsInline
                preload="none"
                poster="/kingdom-poster.jpg"
                aria-label="What If the Kingdom Did Business Together? A 30-second introduction to Cornerstone Directory"
                data-testid="kingdom-intro-video"
              >
                <source src="/connected-kingdom.mp4" type="video/mp4" />
                Your browser does not support video playback. <a href="/connected-kingdom.mp4">Download the introduction.</a>
              </video>
            </div>
          </div>
          <p className="verse-block text-sm max-w-lg mx-auto text-center mt-10">
            "The stone the builders rejected has become the cornerstone." — Psalm 118:22
          </p>
          <div className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-6 max-w-2xl mx-auto">
            {[
              { label: "Members", value: stats?.memberCount || 0, icon: Users },
              { label: "Resources", value: stats?.productCount || 0, icon: BookOpen },
              { label: "Blog Posts", value: stats?.postCount || 0, icon: Star },
              { label: "Businesses", value: stats?.businessCount || 0, icon: Globe },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="text-center" data-testid={`stat-${label.toLowerCase()}`}>
                <Icon className="w-5 h-5 text-primary mx-auto mb-1.5 opacity-80" />
                <div className="text-2xl font-black text-foreground">{value}+</div>
                <div className="text-xs text-muted-foreground font-medium">{label}</div>
              </div>
            ))}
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
              { icon: Gift, title: "Referral Program", desc: "Eligible members can earn referral credits when they introduce new members." },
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
            <Link href="/membership"><Button size="lg" className="brand-gradient text-primary-foreground font-bold">View Membership Details & Pricing</Button></Link>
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
              <Link href="/membership">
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
