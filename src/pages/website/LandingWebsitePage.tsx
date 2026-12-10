import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, MotionConfig } from 'motion/react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Globe,
  Heart,
  Layers,
  Lightbulb,
  Mail,
  MapPin,
  Package,
  Phone,
  Play,
  Rocket,
  Settings,
  ShoppingCart,
  Smartphone,
  Star,
  Target,
  TrendingUp,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { BillingCycle, PlanRecord, PublicMerchantSummary, publicApi } from '@/src/lib/platformApi';
import { WebsiteShell } from './WebsiteShell';

const HERO_SHOWCASE_ASSET = '/assets/aistudio/WhatsApp_Image_2026-12-06_at_8.25.03_AM_283676ed.jpeg';
const FULL_LAYOUT_ASSET = '/assets/aistudio/WhatsApp_Image_2026-12-06_at_8.25.04_AM_4c11cf37.jpeg';

const TESTIMONIAL_PAGES = [
  [
    {
      initials: 'AH',
      name: 'Ahmed Hassan',
      role: 'Business Owner · Hargeisa',
      quote:
        'Ganacsi Pro has transformed our business operations across branches. It is easy to use, fast at the counter, and very reliable.',
    },
    {
      initials: 'FY',
      name: 'Fatima Yusuf',
      role: 'Store Manager · Mogadishu',
      quote:
        'Excellent system with responsive local support. Our cashiers, stock counts, and daily cashbooks stay completely aligned.',
    },
    {
      initials: 'MA',
      name: 'Mohamed Ali',
      role: 'Wholesale Entrepreneur · Burao',
      quote:
        'A complete solution for retail, wholesale carton supply, and accounting management. Having our online /store page is a huge bonus!',
    },
  ],
  [
    {
      initials: 'KN',
      name: 'Khadra Nur',
      role: 'Pharmacy Director · Garowe',
      quote:
        'Batch and expiry alerts alone saved us thousands in prevented stock loss, while ZAAD & eDahab tracking keeps finance effortless.',
    },
    {
      initials: 'OI',
      name: 'Omar Ibrahim',
      role: 'Electronics Retailer · Bosaso',
      quote:
        'Switching between USD and local currency rates with automated Profit & Loss statements gives us total clarity every evening.',
    },
    {
      initials: 'SA',
      name: 'Sahra Abdi',
      role: 'Supermarket Founder · Berbera',
      quote:
        'Setup took minutes and our staff immediately adapted to both the web portal and mobile POS app.',
    },
  ],
];

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function LandingWebsitePage() {
  const navigate = useNavigate();
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [activeMerchants, setActiveMerchants] = useState<PublicMerchantSummary[]>([]);
  const [platformStats, setPlatformStats] = useState({ activeBusinesses: 0, totalBranches: 0 });
  const [plansLoading, setPlansLoading] = useState(true);
  const [billing, setBilling] = useState<BillingCycle>('monthly');
  const [testimonialIdx, setTestimonialIdx] = useState(0);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState<'devices' | 'blueprint'>('devices');

  // Contact Inquiry Form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('Sales & POS Setup');
  const [contactMessage, setContactMessage] = useState('');
  const [submittingContact, setSubmittingContact] = useState(false);

  useEffect(() => {
    let active = true;
    publicApi
      .bootstrap()
      .then((res) => {
        if (!active) return;
        setPlans(res.plans || []);
        setActiveMerchants(res.activeMerchants || []);
        if (res.stats) {
          setPlatformStats({
            activeBusinesses: res.stats.activeBusinesses,
            totalBranches: res.stats.totalBranches,
          });
        }
      })
      .catch(() => {
        if (active) setPlans([]);
      })
      .finally(() => {
        if (active) setPlansLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectPlan = (planId: string) => {
    navigate(`/register?plan=${encodeURIComponent(planId)}&cycle=${billing}`);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) {
      toast.error('Please fill in your name, email, and message.');
      return;
    }
    setSubmittingContact(true);
    try {
      await publicApi.submitContact({
        name: contactName.trim(),
        email: contactEmail.trim(),
        phone: '',
        businessName: 'Ganacsi Pro Landing Inquiry',
        topic: contactTopic,
        message: contactMessage.trim(),
      });
      setContactName('');
      setContactEmail('');
      setContactMessage('');
      toast.success('Thank you! Your inquiry has been sent to Ganacsi Pro.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send inquiry right now.');
    } finally {
      setSubmittingContact(false);
    }
  };

  const currentTestimonials = TESTIMONIAL_PAGES[testimonialIdx % TESTIMONIAL_PAGES.length];

  return (
    <MotionConfig reducedMotion="user">
      <WebsiteShell>
        {/* 1. HERO SECTION */}
        <section className="relative overflow-hidden bg-[linear-gradient(145deg,#F3F8FF_0%,#FFFFFF_52%,#FFF1E6_100%)] pt-10 pb-14 sm:pt-14 sm:pb-18 lg:pt-16 lg:pb-20">
          {/* Subtle Architectural Dot Matrix Accents */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden md:block absolute top-10 left-[44%] w-24 h-24 opacity-25 bg-[radial-gradient(#0B2353_1.5px,transparent_1.5px)] [background-size:12px_12px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none hidden lg:block absolute -top-24 -right-24 w-[440px] h-[440px] rounded-full border-[42px] border-[var(--brand-primary)]/15"
          />

          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
              {/* Left Column */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                className="lg:col-span-6 space-y-6"
              >
                <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.12em] uppercase text-[#0B2353]">
                  <Zap className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                  <span>SMART BUSINESS PLATFORM</span>
                </div>

                <div className="space-y-2">
                  <h1 className="font-heading text-[clamp(2.35rem,4.5vw,3.75rem)] font-extrabold tracking-tight leading-[1.06] text-[#0B2353] [text-wrap:balance]">
                    Ganacsi <span className="text-[var(--brand-primary)]">Pro</span>
                  </h1>
                  <div className="font-heading text-xl sm:text-2xl lg:text-[28px] font-extrabold text-[#0B2353] leading-snug">
                    Business Management System
                  </div>
                </div>

                <p className="text-[15px] sm:text-base text-slate-600 leading-relaxed max-w-[48ch]">
                  Manage sales, inventory, purchases, accounting, and business performance — all in one unified web and mobile platform.
                </p>

                {/* Primary + Video Preview CTAs */}
                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <Link
                    to="/register"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-full bg-[linear-gradient(90deg,var(--brand-primary-light),var(--brand-primary))] hover:brightness-95 text-[var(--brand-primary-fg)] text-xs sm:text-sm font-bold shadow-[0_14px_28px_-12px_var(--brand-primary-tint)] transition-all whitespace-nowrap shrink-0"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => setDemoModalOpen(true)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-full border border-[#DCE3EE] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <span className="w-5 h-5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                    <span>Watch Demo</span>
                  </button>
                </div>

                {/* 4 Hero Stat Cards matching Attachment 1 */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
                  {[
                    {
                      icon: Briefcase,
                      value: `${platformStats.activeBusinesses > 0 ? platformStats.activeBusinesses : 500}+`,
                      label: 'Active Stores',
                    },
                    {
                      icon: Users,
                      value: `${platformStats.totalBranches > 0 ? platformStats.totalBranches : 120}+`,
                      label: 'Branch Hubs',
                    },
                    {
                      icon: Award,
                      value: '14+',
                      label: 'ERP Modules',
                    },
                    {
                      icon: Star,
                      value: '11',
                      label: 'Sectors Served',
                    },
                  ].map((stat, i) => (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, delay: 0.1 + i * 0.05, ease: EASE_OUT }}
                      className="rounded-2xl border border-[#EAEFF7] bg-white/95 p-3.5 text-center space-y-1 shadow-[0_12px_24px_-18px_rgba(11,35,83,0.18)]"
                    >
                      <span className="w-8 h-8 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
                        <stat.icon className="w-4 h-4" />
                      </span>
                      <div className="font-heading text-lg font-extrabold text-[#0B2353] tabular-nums leading-tight pt-0.5">
                        {stat.value}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500 truncate">{stat.label}</div>
                    </motion.div>
                  ))}
                </div>
              </motion.div>

              {/* Right Column: Featured Ganacsi Pro Laptop + Mobile Asset with Floating Badges */}
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT }}
                className="lg:col-span-6 relative flex items-center justify-center"
              >
                {/* Glowing Orange Halo Ring Behind Showcase */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-[88%] h-[88%] rounded-full bg-[radial-gradient(circle,rgba(255,90,0,0.2)_0%,rgba(255,90,0,0)_68%)]"
                />

                <div className="relative w-full">
                  <div className="rounded-3xl border border-white/80 bg-white p-2 sm:p-3 shadow-[0_28px_65px_-22px_rgba(11,35,83,0.28)] overflow-hidden">
                    <img
                      src={HERO_SHOWCASE_ASSET}
                      alt="Ganacsi Pro Web Dashboard and Mobile POS Showcase"
                      referrerPolicy="no-referrer"
                      className="w-full h-auto rounded-2xl object-cover block"
                    />
                  </div>

                  {/* Floating Animated Metrics Pill Top-Right */}
                  <motion.div
                    animate={{ y: [0, -6, 0] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="hidden sm:flex items-center gap-2.5 absolute -top-3 right-4 z-20 rounded-2xl border border-[#ECEEF2] bg-white px-3.5 py-2.5 shadow-[0_16px_32px_-16px_rgba(11,35,83,0.25)]"
                  >
                    <span className="w-8 h-8 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
                      <TrendingUp className="w-4 h-4" />
                    </span>
                    <div className="leading-tight">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">REAL-TIME SYNC</div>
                      <div className="text-xs font-extrabold text-[#0B2353]">Web + Mobile POS</div>
                    </div>
                  </motion.div>

                  {/* Floating Animated Currency Badge Bottom-Left */}
                  <motion.div
                    animate={{ y: [0, 5, 0] }}
                    transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
                    className="hidden sm:flex items-center gap-2.5 absolute -bottom-3 left-5 z-20 rounded-2xl border border-[#ECEEF2] bg-white px-3.5 py-2.5 shadow-[0_16px_32px_-16px_rgba(11,35,83,0.25)]"
                  >
                    <span className="w-8 h-8 rounded-xl bg-[#EEF4FF] text-[#0B2353] flex items-center justify-center">
                      <Globe className="w-4 h-4" />
                    </span>
                    <div className="leading-tight">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">CURRENCIES</div>
                      <div className="text-xs font-extrabold text-[#0B2353]">USD · SOS · SLS</div>
                    </div>
                  </motion.div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* 2. ABOUT GANACSI PRO — SPLIT EDITORIAL + 2x2 FEATURE CARDS */}
        <section className="bg-white py-14 sm:py-20 border-t border-[#F0F3F8]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="lg:col-span-5 space-y-5"
            >
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.12em] uppercase text-[var(--brand-primary)]">
                  <Zap className="w-3.5 h-3.5" />
                  <span>ABOUT GANACSI PRO</span>
                </div>
                <h2 className="font-heading text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#0B2353] leading-tight [text-wrap:balance]">
                  Inspiring Business{' '}
                  <span className="text-[var(--brand-primary)] block sm:inline">
                    Growth &amp; Success
                  </span>
                </h2>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">
                Ganacsi Pro is a powerful and easy-to-use business management system designed to help you unify counter sales, multi-warehouse inventory, accounting ledgers, staff permissions, and your live customer storefront.
              </p>

              <Link
                to="/about"
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[linear-gradient(90deg,var(--brand-primary-light),var(--brand-primary))] hover:brightness-95 text-[var(--brand-primary-fg)] text-xs font-bold shadow-[0_12px_24px_-12px_var(--brand-primary-tint)] transition-all"
              >
                <span>Learn More</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </motion.div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  icon: Lightbulb,
                  title: 'Smart Automation',
                  desc: 'Turn daily invoices, purchases, and cashbooks into automated ledger insights.',
                },
                {
                  icon: Target,
                  title: 'Attention to Detail',
                  desc: 'Track exact branch balances, batch expiry dates, and supplier payables.',
                },
                {
                  icon: Clock,
                  title: 'Fast Local Checkout',
                  desc: 'Complete retail and wholesale sales via Cash, ZAAD, eDahab, or Bank Transfer.',
                },
                {
                  icon: Heart,
                  title: 'Client Focused',
                  desc: 'Built for business owners, store managers, cashiers, and field teams.',
                },
              ].map((card, idx) => (
                <motion.div
                  key={card.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: idx * 0.06, ease: EASE_OUT }}
                  className="rounded-2xl border border-[#EAEFF7] bg-[#FCFDFF] hover:bg-white hover:border-[var(--brand-primary)]/40 p-6 flex items-start gap-4 transition-all duration-200 shadow-[0_10px_28px_-22px_rgba(11,35,83,0.16)]"
                >
                  <span className="w-11 h-11 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                    <card.icon className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <h3 className="font-heading text-sm sm:text-base font-extrabold text-[#0B2353]">
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. OUR MODULES — WHAT WE DO */}
        <section className="bg-[#F9FBFF] py-14 sm:py-18 border-t border-[#EEF2F8]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-9">
            <div className="text-center space-y-1.5">
              <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[var(--brand-primary)]">
                — OUR MODULES —
              </div>
              <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353]">
                What We Do
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  icon: ShoppingCart,
                  iconStyle: 'bg-[#FFF1E8] text-[#FF5A00]',
                  title: 'Sales & POS',
                  desc: 'Process retail and wholesale sales quickly with thermal receipts and online /store orders.',
                  to: '/features/pos',
                },
                {
                  icon: Package,
                  iconStyle: 'bg-[#EFF6FF] text-[#2563EB]',
                  title: 'Inventory Management',
                  desc: 'Track warehouse stock in real time across branches with carton conversions and alerts.',
                  to: '/features/inventory',
                },
                {
                  icon: FileText,
                  iconStyle: 'bg-[#ECFDF5] text-[#059669]',
                  title: 'Purchases & Expenses',
                  desc: 'Manage supplier purchase orders, payables, and categorized operating expenses cleanly.',
                  to: '/features/purchases',
                },
                {
                  icon: BarChart3,
                  iconStyle: 'bg-[#F5F3FF] text-[#7C3AED]',
                  title: 'Reports & Analytics',
                  desc: 'Get instant Profit & Loss, Balance Sheet, Z-Reports, and AI-powered business insights.',
                  to: '/features/reports',
                },
              ].map((mod, idx) => (
                <motion.div
                  key={mod.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE_OUT }}
                  className="group rounded-2xl border border-[#EAEFF7] bg-white p-6 text-center flex flex-col items-center justify-between gap-5 hover:-translate-y-1 hover:border-[var(--brand-primary)]/45 hover:shadow-[0_18px_36px_-22px_rgba(11,35,83,0.2)] transition-all duration-200"
                >
                  <div className="space-y-4 flex flex-col items-center">
                    <span className={`w-13 h-13 rounded-full flex items-center justify-center ${mod.iconStyle}`}>
                      <mod.icon className="w-6 h-6" />
                    </span>
                    <div className="space-y-1.5">
                      <h3 className="font-heading text-base font-extrabold text-[#0B2353]">
                        {mod.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{mod.desc}</p>
                    </div>
                  </div>
                  <Link
                    to={mod.to}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-primary)] group-hover:underline"
                  >
                    <span>Explore</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. DASHBOARD SHOWCASE — POWERFUL DASHBOARD AT YOUR FINGERTIPS */}
        <section
          id="dashboard-showcase"
          className="relative overflow-hidden bg-white py-16 sm:py-20 border-t border-[#EEF2F8]"
        >
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="lg:col-span-5 space-y-5"
            >
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.12em] uppercase text-[var(--brand-primary)]">
                  <Zap className="w-3.5 h-3.5" />
                  <span>DASHBOARD SHOWCASE</span>
                </div>
                <h2 className="font-heading text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#0B2353] leading-tight [text-wrap:balance]">
                  Powerful Dashboard at Your Fingertips
                </h2>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">
                Get real-time insights with clean web &amp; mobile dashboards, role-scoped staff workspaces, and automated daily reporting.
              </p>

              <ul className="space-y-2.5 text-xs sm:text-sm font-semibold text-[#0B2353]">
                {[
                  'Live Sales & Payment Mix Analytics',
                  'Multi-Branch Inventory Overview',
                  'Real-Time Business Performance & P&L',
                ].map((bullet) => (
                  <li key={bullet} className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/business/login"
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[linear-gradient(90deg,var(--brand-primary-light),var(--brand-primary))] hover:brightness-95 text-[var(--brand-primary-fg)] text-xs font-bold shadow-[0_12px_24px_-12px_var(--brand-primary-tint)] transition-all"
                >
                  <span>Explore Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/mobile"
                  className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-full border border-[#DCE3EE] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] text-xs font-bold transition-colors"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                  <span>Mobile App</span>
                </Link>
              </div>
            </motion.div>

            {/* Right Showcase Column displaying both visual assets cleanly */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT }}
              className="lg:col-span-7 space-y-4"
            >
              <div className="flex items-center justify-end gap-2">
                <div className="inline-flex items-center p-1 rounded-full border border-[#EAEFF7] bg-[#F8FAFF]">
                  <button
                    type="button"
                    onClick={() => setShowcaseMode('devices')}
                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                      showcaseMode === 'devices'
                        ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]'
                        : 'text-slate-600 hover:text-[#0B2353]'
                    }`}
                  >
                    Web &amp; Mobile View
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowcaseMode('blueprint')}
                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                      showcaseMode === 'blueprint'
                        ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]'
                        : 'text-slate-600 hover:text-[#0B2353]'
                    }`}
                  >
                    Full Platform Preview
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                <div className="sm:col-span-9 rounded-3xl border border-[#EAEFF7] bg-[#F9FBFF] p-3 shadow-[0_24px_50px_-24px_rgba(11,35,83,0.22)] overflow-hidden">
                  <img
                    src={showcaseMode === 'devices' ? HERO_SHOWCASE_ASSET : FULL_LAYOUT_ASSET}
                    alt="Ganacsi Pro Live Dashboard and System Preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-[270px] sm:h-[340px] object-cover object-top rounded-2xl block transition-all duration-300"
                  />
                </div>

                {/* Companion Clickable Preview Card using Attachment 1 */}
                <button
                  type="button"
                  onClick={() =>
                    setShowcaseMode((prev) => (prev === 'devices' ? 'blueprint' : 'devices'))
                  }
                  className="sm:col-span-3 rounded-3xl border border-[#EAEFF7] bg-[#0B2353] text-white p-2.5 flex flex-col justify-between gap-2.5 text-left hover:border-[var(--brand-primary)] transition-colors cursor-pointer group overflow-hidden"
                >
                  <div className="w-full h-36 sm:h-52 rounded-2xl overflow-hidden bg-white">
                    <img
                      src={showcaseMode === 'devices' ? FULL_LAYOUT_ASSET : HERO_SHOWCASE_ASSET}
                      alt="Ganacsi Pro Ecosystem Layout"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="px-1.5 pb-1 space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--brand-primary-light)]">
                      {showcaseMode === 'devices' ? 'SYSTEM TOUR' : 'LIVE DEVICES'}
                    </div>
                    <div className="text-xs font-bold leading-snug">
                      {showcaseMode === 'devices' ? 'Switch View →' : 'Back to Devices →'}
                    </div>
                  </div>
                </button>
              </div>
            </motion.div>
          </div>
        </section>

        {/* 5. VERIFIED BUSINESSES POWERED BY GANACSIPRO (Direct Storefront Links) */}
        <section className="bg-[#F9FBFF] py-14 sm:py-18 border-t border-[#EEF2F8]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-bold tracking-[0.12em] uppercase text-[var(--brand-primary)]">
                  LIVE PLATFORM NETWORK
                </div>
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353]">
                  Verified businesses powered by GanacsiPro
                </h2>
              </div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 tabular-nums">
                <Globe className="w-4 h-4 text-[var(--brand-primary)]" />
                <span>
                  {platformStats.activeBusinesses} active business{platformStats.activeBusinesses === 1 ? '' : 'es'} ·{' '}
                  {platformStats.totalBranches} branch{platformStats.totalBranches === 1 ? '' : 'es'}
                </span>
              </div>
            </div>

            {activeMerchants.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#D6DFED] bg-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex items-start gap-4">
                  <span className="w-11 h-11 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] hidden sm:flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </span>
                  <div className="space-y-1">
                    <div className="font-heading text-base font-bold text-[#0B2353]">
                      Launch your verified storefront on GanacsiPro
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
                      Approved merchants automatically receive an online e-commerce storefront synced with their live POS &amp; warehouse catalog.
                    </p>
                  </div>
                </div>
                <Link
                  to="/register"
                  className="px-5 py-3 min-h-[44px] rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-fg)] text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
                >
                  <span>Register Business</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {activeMerchants.map((m) => (
                  <Link
                    key={m.id}
                    to={`/store/${m.slug || m.id}`}
                    className="group rounded-2xl border border-[#EAEFF7] bg-white hover:border-[var(--brand-primary)]/45 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-20px_rgba(11,35,83,0.2)] p-6 flex flex-col justify-between gap-5 transition-all duration-200"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-3.5">
                        {m.logo ? (
                          <img
                            src={m.logo}
                            alt={m.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-contain bg-white border border-[#ECEEF2] p-1 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-heading font-extrabold text-lg flex items-center justify-center shrink-0">
                            {m.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-heading text-sm font-extrabold text-[#0B2353] group-hover:text-[var(--brand-primary)] transition-colors truncate">
                            {m.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {m.category}
                            {typeof m.productCount === 'number' && m.productCount > 0
                              ? ` · ${m.productCount} products`
                              : ''}
                          </div>
                        </div>
                      </div>
                      {m.tagline && (
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {m.tagline}
                        </p>
                      )}
                    </div>
                    <div className="pt-3.5 border-t border-[#F1F4FA] flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-600 truncate">
                        {[m.city, m.country].filter(Boolean).join(', ')}
                      </span>
                      <span className="font-bold text-[var(--brand-primary)] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                        <span>Visit Storefront</span>
                        <ArrowRight className="w-3 h-3 transition-transform duration-200 group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 6. HOW IT WORKS — GET STARTED IN 4 SIMPLE STEPS */}
        <section className="bg-white py-14 sm:py-18 border-t border-[#EEF2F8]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="text-center space-y-1.5">
              <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[var(--brand-primary)]">
                — HOW IT WORKS —
              </div>
              <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353]">
                Get Started in 4 Simple Steps
              </h2>
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-7 left-[14%] right-[14%] h-px border-t border-dashed border-[#FAD6BE] z-0"
              />

              {[
                {
                  icon: UserPlus,
                  title: 'Sign Up',
                  desc: 'Create your verified owner account in minutes via phone & email OTP.',
                },
                {
                  icon: Settings,
                  title: 'Set Up Business',
                  desc: 'Add your business logo, branches, USD/SOS/SLS currency, and select a plan.',
                },
                {
                  icon: Rocket,
                  title: 'Start Using',
                  desc: 'Manage counter POS, stock, purchases, and staff accounts effortlessly.',
                },
                {
                  icon: TrendingUp,
                  title: 'Grow Faster',
                  desc: 'Launch your public /store storefront and scale multi-branch profits.',
                },
              ].map((step, idx) => (
                <motion.div
                  key={step.title}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: idx * 0.08, ease: EASE_OUT }}
                  className="relative z-10 flex flex-col items-center text-center space-y-3.5"
                >
                  <span className="w-14 h-14 rounded-full bg-[var(--brand-primary-soft)] border border-[#FAD6BE] text-[var(--brand-primary)] flex items-center justify-center shadow-[0_10px_24px_-14px_var(--brand-primary-tint)]">
                    <step.icon className="w-6 h-6" />
                  </span>
                  <div className="space-y-1 max-w-[230px]">
                    <h3 className="font-heading text-sm sm:text-base font-extrabold text-[#0B2353]">
                      {step.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{step.desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* 7. TESTIMONIALS — WHAT OUR CLIENTS SAY */}
        <section className="bg-[#F9FBFF] py-14 sm:py-18 border-t border-[#EEF2F8]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center space-y-1.5">
              <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[var(--brand-primary)]">
                — TESTIMONIALS —
              </div>
              <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353]">
                What Our Clients Say
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setTestimonialIdx(
                    (prev) => (prev - 1 + TESTIMONIAL_PAGES.length) % TESTIMONIAL_PAGES.length
                  )
                }
                aria-label="Previous testimonials"
                className="hidden md:flex w-10 h-10 rounded-full border border-[#E2E8F0] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-5">
                {currentTestimonials.map((item, idx) => (
                  <motion.div
                    key={`${testimonialIdx}_${idx}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: idx * 0.05, ease: EASE_OUT }}
                    className="rounded-2xl border border-[#EAEFF7] bg-white p-6 flex flex-col justify-between gap-4 shadow-[0_12px_28px_-22px_rgba(11,35,83,0.18)]"
                  >
                    <div className="flex items-start gap-3.5">
                      <span className="w-10 h-10 rounded-full bg-[#0B2353] text-white font-heading text-xs font-extrabold flex items-center justify-center shrink-0">
                        {item.initials}
                      </span>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        &ldquo;{item.quote}&rdquo;
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[#F4F6FA] flex items-center justify-between gap-2">
                      <div>
                        <div className="font-heading text-xs font-extrabold text-[#0B2353]">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500">{item.role}</div>
                      </div>
                      <div className="flex items-center gap-0.5 text-amber-400">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star key={s} className="w-3 h-3 fill-current" />
                        ))}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setTestimonialIdx((prev) => (prev + 1) % TESTIMONIAL_PAGES.length)}
                aria-label="Next testimonials"
                className="hidden md:flex w-10 h-10 rounded-full border border-[#E2E8F0] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-2">
              {TESTIMONIAL_PAGES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setTestimonialIdx(idx)}
                  aria-label={`Testimonial slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === testimonialIdx
                      ? 'w-6 bg-[var(--brand-primary)]'
                      : 'w-2 bg-slate-300'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* 8. LIVE PRICING PLANS (Synced with Super Admin Backend) */}
        <section id="pricing" className="bg-white py-14 sm:py-18 border-t border-[#EEF2F8]">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-bold tracking-[0.12em] uppercase text-[var(--brand-primary)]">
                  PRICING &amp; PLANS
                </div>
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353]">
                  Flexible subscriptions for every business size
                </h2>
              </div>

              <div className="inline-flex items-center p-1 rounded-full border border-[#EAEFF7] bg-[#F8FAFF] self-start md:self-auto">
                <button
                  type="button"
                  onClick={() => setBilling('monthly')}
                  className={`px-4 py-2 min-h-[38px] rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    billing === 'monthly'
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]'
                      : 'text-slate-600 hover:text-[#0B2353]'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBilling('annual')}
                  className={`px-4 py-2 min-h-[38px] rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    billing === 'annual'
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]'
                      : 'text-slate-600 hover:text-[#0B2353]'
                  }`}
                >
                  Annual Billing
                </button>
              </div>
            </div>

            {plansLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-72 rounded-2xl border border-[#EAEFF7] bg-[#F9FBFF] animate-pulse" />
                ))}
              </div>
            ) : plans.length === 0 ? (
              <div className="rounded-2xl border border-[#EAEFF7] bg-[#F9FBFF] p-8 text-center text-xs text-slate-600">
                Visit Registration to view available business subscription plans.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
                {plans.map((plan) => {
                  const price = billing === 'annual' ? plan.annualPrice : plan.monthlyPrice;
                  return (
                    <div
                      key={plan.id}
                      className={`rounded-2xl bg-white p-6 flex flex-col justify-between transition-all duration-200 ${
                        plan.highlighted
                          ? 'border-2 border-[var(--brand-primary)] shadow-[0_20px_44px_-24px_var(--brand-primary-tint)]'
                          : 'border border-[#EAEFF7] hover:border-[var(--brand-primary)]/45'
                      }`}
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-heading text-base font-extrabold text-[#0B2353]">
                            {plan.name}
                          </h3>
                          {plan.highlighted && (
                            <span className="text-[11px] font-bold text-[var(--brand-primary)]">
                              Popular
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 min-h-[32px]">{plan.tagline}</p>

                        <div className="pt-3 border-t border-[#F1F4FA]">
                          <div className="flex items-baseline gap-1">
                            <span className="font-heading text-2xl font-extrabold text-[#0B2353] tabular-nums">
                              {plan.currency} {price}
                            </span>
                            <span className="text-xs text-slate-500">
                              /{billing === 'annual' ? 'year' : 'month'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                            {plan.limits.maxBranches} branch(es) · {plan.limits.maxUsers} users
                          </div>
                        </div>

                        <ul className="space-y-2 pt-1">
                          {plan.features.slice(0, 4).map((feat) => (
                            <li key={feat} className="flex items-start gap-2 text-xs text-slate-700">
                              <Check className="w-3.5 h-3.5 text-[var(--brand-primary)] shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectPlan(plan.id)}
                        className={`mt-5 w-full py-2.5 px-4 min-h-[42px] rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          plan.highlighted
                            ? 'bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-fg)]'
                            : 'border border-[#DCE3EE] bg-[#F9FBFF] hover:border-[var(--brand-primary)] text-[#0B2353]'
                        }`}
                      >
                        <span>Choose {plan.name}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 9. SIGNATURE NAVY-TO-ORANGE GRADIENT CTA BANNER */}
        <section className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="rounded-3xl sm:rounded-full bg-[linear-gradient(90deg,#0B2353_0%,#1B3F7B_48%,var(--brand-primary)_100%)] text-white px-6 py-6 sm:px-10 sm:py-6 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-[0_22px_50px_-20px_rgba(11,35,83,0.45)]"
          >
            <div className="flex items-center gap-4">
              <span className="w-12 h-12 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <Rocket className="w-5 h-5 text-white" />
              </span>
              <div className="space-y-0.5">
                <h2 className="font-heading text-lg sm:text-xl font-extrabold">
                  Ready to Grow Your Business?
                </h2>
                <p className="text-xs text-slate-200">
                  Launch your POS, inventory, accounting, and live online storefront with Ganacsi Pro today.
                </p>
              </div>
            </div>

            <Link
              to="/register"
              className="px-6 py-3 min-h-[44px] rounded-full bg-white hover:bg-slate-50 text-[#0B2353] text-xs font-extrabold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors shadow-sm"
            >
              <span>Start Free Trial</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
            </Link>
          </motion.div>
        </section>

        {/* 10. CONTACT & DIRECT INQUIRY SECTION */}
        <section className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16">
          <div className="rounded-3xl border border-[#EAEFF7] bg-white p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-bold tracking-[0.12em] uppercase text-[var(--brand-primary)]">
                  CONTACT US
                </div>
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353] [text-wrap:balance]">
                  Have questions about your business setup?
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Reach our onboarding specialists for retail, wholesale, pharmacy, or multi-branch enterprise deployment.
                </p>
              </div>

              <div className="space-y-3 text-xs text-slate-600 pt-2">
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="w-9 h-9 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#0B2353]">Phone &amp; WhatsApp</div>
                    <div>+252 63 123 4567</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#0B2353]">Email</div>
                    <div>info@ganacsipro.com</div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#0B2353]">Offices</div>
                    <div>Mogadishu &amp; Hargeisa, Somalia</div>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={handleContactSubmit} className="lg:col-span-7 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Full Name *"
                  className="w-full h-11 px-4 rounded-xl border border-[#DCE3EE] bg-[#FCFDFF] text-xs text-[#0B2353] focus:outline-none focus:border-[var(--brand-primary)]"
                />
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Email Address *"
                  className="w-full h-11 px-4 rounded-xl border border-[#DCE3EE] bg-[#FCFDFF] text-xs text-[#0B2353] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>

              <select
                value={contactTopic}
                onChange={(e) => setContactTopic(e.target.value)}
                aria-label="Inquiry Topic"
                className="w-full h-11 px-4 rounded-xl border border-[#DCE3EE] bg-[#FCFDFF] text-xs text-[#0B2353] focus:outline-none focus:border-[var(--brand-primary)]"
              >
                <option value="Sales & POS Setup">Sales &amp; POS Setup</option>
                <option value="Inventory & Multi-Branch">Inventory &amp; Multi-Branch</option>
                <option value="Wholesale & Online Store">Wholesale &amp; Online Store</option>
                <option value="Accounting & Payroll">Accounting &amp; Payroll</option>
              </select>

              <textarea
                required
                rows={4}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="Tell us about your business..."
                className="w-full p-4 rounded-xl border border-[#DCE3EE] bg-[#FCFDFF] text-xs text-[#0B2353] focus:outline-none focus:border-[var(--brand-primary)] resize-none"
              />

              <button
                type="submit"
                disabled={submittingContact}
                className="px-6 py-3 min-h-[44px] rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-fg)] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
              >
                <span>{submittingContact ? 'Sending...' : 'Send Message'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </section>

        {/* INTERACTIVE DEMO & PLATFORM SHOWCASE MODAL */}
        {demoModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Ganacsi Pro Interactive Preview"
            onClick={() => setDemoModalOpen(false)}
          >
            <div
              className="bg-white rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl border border-[#EAEFF7] max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#EAEFF7] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[var(--brand-primary)]" />
                  <h3 className="font-heading text-base font-extrabold text-[#0B2353]">
                    Ganacsi Pro Interactive System Showcase
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(false)}
                  aria-label="Close demo preview"
                  className="w-9 h-9 rounded-full border border-[#EAEFF7] flex items-center justify-center text-slate-500 hover:text-[#0B2353] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-[#EAEFF7] overflow-hidden bg-[#F9FBFF]">
                    <img
                      src={HERO_SHOWCASE_ASSET}
                      alt="Ganacsi Pro Web and Mobile POS Devices"
                      referrerPolicy="no-referrer"
                      className="w-full h-56 object-cover"
                    />
                    <div className="p-3.5 text-xs font-bold text-[#0B2353]">
                      Web Portal &amp; Mobile Counter POS Sync
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#EAEFF7] overflow-hidden bg-[#F9FBFF]">
                    <img
                      src={FULL_LAYOUT_ASSET}
                      alt="Ganacsi Pro Full Platform Blueprint"
                      referrerPolicy="no-referrer"
                      className="w-full h-56 object-cover object-top"
                    />
                    <div className="p-3.5 text-xs font-bold text-[#0B2353]">
                      Complete Business Management Ecosystem
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#EAEFF7]">
                  <Link
                    to="/business/login"
                    onClick={() => setDemoModalOpen(false)}
                    className="px-5 py-2.5 rounded-full border border-[#DCE3EE] text-xs font-bold text-[#0B2353] hover:border-[var(--brand-primary)]"
                  >
                    Open Business Portal
                  </Link>
                  <Link
                    to="/mobile"
                    onClick={() => setDemoModalOpen(false)}
                    className="px-5 py-2.5 rounded-full border border-[#DCE3EE] text-xs font-bold text-[#0B2353] hover:border-[var(--brand-primary)]"
                  >
                    Launch Mobile POS
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setDemoModalOpen(false)}
                    className="px-6 py-2.5 rounded-full bg-[var(--brand-primary)] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Start Registration</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </WebsiteShell>
    </MotionConfig>
  );
}
