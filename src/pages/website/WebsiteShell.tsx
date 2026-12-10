import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Globe, Menu, Send, TrendingUp, X } from 'lucide-react';
import { toast } from 'sonner';
import { publicApi } from '@/src/lib/platformApi';

interface WebsiteShellProps {
  children: React.ReactNode;
}

const BRAND_LOGO_SRC = '/assets/aistudio/IMG_1371_9829a28b.jpeg';

export function GanacsiProLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const [failed, setFailed] = useState(false);
  const heightCls = size === 'sm' ? 'h-9' : 'h-10 sm:h-11';

  if (failed) {
    return (
      <span className="inline-flex items-center gap-2 font-heading text-xl font-extrabold tracking-tight text-[#14171F] whitespace-nowrap shrink-0">
        <span
          className="w-8 h-8 rounded-xl bg-[linear-gradient(135deg,var(--brand-primary-light),var(--brand-primary-hover))] text-[var(--brand-primary-fg)] flex items-center justify-center"
          aria-hidden="true"
        >
          <TrendingUp className="w-4 h-4" strokeWidth={2.4} />
        </span>
        <span>
          GANACSI<span className="ml-1 px-1.5 py-0.5 rounded-md bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]">PRO</span>
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-xl overflow-hidden bg-[var(--brand-primary)] px-1.5 py-0.5 shadow-[0_6px_16px_-6px_var(--brand-primary-tint)] ring-1 ring-[var(--brand-primary)]/25 shrink-0">
      <img
        src={BRAND_LOGO_SRC}
        alt="GanacsiPro"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${heightCls} w-auto object-contain block select-none`}
      />
    </span>
  );
}

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Features', to: '/features' },
  { label: 'Solutions', to: '/solutions' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'How It Works', to: '/how-it-works' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export function WebsiteShell({ children }: WebsiteShellProps) {
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submittingNewsletter, setSubmittingNewsletter] = useState(false);

  const isActive = (to: string) => {
    if (to === '/') return pathname === '/';
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubmittingNewsletter(true);
    try {
      await publicApi.submitContact({
        name: 'GanacsiPro Newsletter Subscriber',
        email: newsletterEmail.trim(),
        phone: '',
        businessName: 'Newsletter',
        topic: 'Newsletter Subscription',
        message: 'Subscribed from GanacsiPro website footer.',
      });
      setNewsletterEmail('');
      toast.success('Subscribed to GanacsiPro updates!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to subscribe right now.');
    } finally {
      setSubmittingNewsletter(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FCFCFD] text-[#14171F] flex flex-col overflow-x-hidden">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[#ECEEF2] bg-white/95 backdrop-blur-md">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <Link
            to="/"
            aria-label="GanacsiPro Home"
            className="inline-flex items-center whitespace-nowrap shrink-0"
          >
            <GanacsiProLogo size="md" />
          </Link>

          <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-slate-600">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 py-1 underline-offset-4 transition-colors ${
                  isActive(item.to)
                    ? 'text-[var(--brand-primary)] font-semibold underline decoration-2'
                    : 'hover:text-[var(--brand-primary)] hover:underline'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <Link
              to="/login"
              className="px-4 py-2 min-h-[40px] inline-flex items-center rounded-full text-[13px] font-semibold text-[#14171F] hover:text-[var(--brand-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="px-5 py-2 min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-fg)] text-[13px] font-bold transition-colors whitespace-nowrap shrink-0 shadow-[0_8px_18px_-8px_var(--brand-primary-tint)]"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#ECEEF2] text-[#14171F] hover:border-[var(--brand-primary)]/40 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#ECEEF2] bg-white px-4 py-4 space-y-1.5">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium ${
                  isActive(item.to)
                    ? 'bg-[var(--brand-surface-accent)] text-[var(--brand-accent-fg)] font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{item.label}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-50" />
              </Link>
            ))}
            <div className="pt-3 border-t border-[#ECEEF2] flex items-center gap-2.5">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 text-center py-2.5 min-h-[44px] flex items-center justify-center rounded-full border border-[#ECEEF2] text-sm font-semibold text-[#14171F]"
              >
                Login
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 text-center py-2.5 min-h-[44px] flex items-center justify-center rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] text-sm font-bold"
              >
                Get Started
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Deep Navy Footer matching GanacsiPro Design */}
      <footer className="bg-[#0B2353] text-white">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-3 space-y-3">
            <Link to="/" aria-label="GanacsiPro Home" className="inline-flex items-center">
              <GanacsiProLogo size="md" />
            </Link>
            <p className="text-xs text-slate-300 leading-relaxed max-w-xs">
              Your Business. Under Control. Nidaam casri ah oo maamula iibka, bakhaarka, xisaabaadka iyo dukaamada onlaynka ah.
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-300 pt-1">
              <Globe className="w-3.5 h-3.5 text-[var(--brand-primary-light)]" />
              <span>USD · SOS · SLS · East Africa</span>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-2.5 text-xs">
            <div className="font-heading font-bold text-white text-xs">Quick Links</div>
            <div className="flex flex-col gap-2 text-slate-300">
              <Link to="/" className="hover:text-[var(--brand-primary-light)] transition-colors">Home</Link>
              <Link to="/about" className="hover:text-[var(--brand-primary-light)] transition-colors">About</Link>
              <Link to="/features" className="hover:text-[var(--brand-primary-light)] transition-colors">Features</Link>
              <Link to="/pricing" className="hover:text-[var(--brand-primary-light)] transition-colors">Pricing</Link>
              <Link to="/contact" className="hover:text-[var(--brand-primary-light)] transition-colors">Contact</Link>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-2.5 text-xs">
            <div className="font-heading font-bold text-white text-xs">Our Services</div>
            <div className="flex flex-col gap-2 text-slate-300">
              <Link to="/features/pos" className="hover:text-[var(--brand-primary-light)] transition-colors">Sales &amp; POS</Link>
              <Link to="/features/inventory" className="hover:text-[var(--brand-primary-light)] transition-colors">Inventory Management</Link>
              <Link to="/features/purchases" className="hover:text-[var(--brand-primary-light)] transition-colors">Purchases &amp; Expenses</Link>
              <Link to="/features/reports" className="hover:text-[var(--brand-primary-light)] transition-colors">Reports &amp; Analytics</Link>
              <Link to="/business/login" className="hover:text-[var(--brand-primary-light)] transition-colors">Business Portal</Link>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-2.5 text-xs">
            <div className="font-heading font-bold text-white text-xs">Resources</div>
            <div className="flex flex-col gap-2 text-slate-300">
              <Link to="/mobile" className="hover:text-[var(--brand-primary-light)] transition-colors">Mobile App</Link>
              <Link to="/faq" className="hover:text-[var(--brand-primary-light)] transition-colors">FAQs</Link>
              <Link to="/privacy" className="hover:text-[var(--brand-primary-light)] transition-colors">Privacy Policy</Link>
              <Link to="/terms" className="hover:text-[var(--brand-primary-light)] transition-colors">Terms &amp; Conditions</Link>
              <Link to="/admin/login" className="hover:text-[var(--brand-primary-light)] transition-colors">Super Admin</Link>
            </div>
          </div>

          <div className="lg:col-span-3 space-y-3 text-xs">
            <div className="font-heading font-bold text-white text-xs">Stay Connected</div>
            <p className="text-slate-300 leading-relaxed">
              Subscribe to get product updates, retail tools, and release news from GanacsiPro.
            </p>
            <form onSubmit={handleNewsletterSubmit} className="flex items-center gap-1.5">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Your email"
                className="flex-1 min-w-0 h-10 px-3.5 rounded-lg border border-white/15 bg-white/10 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:border-[var(--brand-primary-light)]"
              />
              <button
                type="submit"
                disabled={submittingNewsletter}
                aria-label="Subscribe to newsletter"
                className="w-10 h-10 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-fg)] flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        <div className="border-t border-white/10 bg-[#081B40]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-300">
            <div>© {new Date().getFullYear()} Ganacsi Pro. All rights reserved.</div>
            <div>Built for smarter businesses across Somalia &amp; East Africa</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
