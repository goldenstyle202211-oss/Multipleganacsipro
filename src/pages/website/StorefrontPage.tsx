import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, MotionConfig } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Boxes,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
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
  Menu,
  MessageCircle,
  Minus,
  Package,
  PackageCheck,
  Phone,
  Plus,
  Rocket,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Target,
  Trash2,
  TrendingUp,
  Truck,
  User,
  UserPlus,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  publicApi,
  StorefrontDataResponse,
  StorefrontOrderResponse,
  StorefrontProductDto,
  StorefrontProductVariantDto,
} from '@/src/lib/platformApi';

import heroElectronicsImg from '@/src/assets/images/storefront_hero_electronics_1796211500155.jpg';
import heroEssentialsImg from '@/src/assets/images/storefront_hero_essentials_1796211500855.jpg';
import lifestyleProductImg from '@/src/assets/images/storefront_product_lifestyle_1796211501738.jpg';
import companyShowroomImg from '@/src/assets/images/storefront_company_showroom_1796245483397.jpg';
import wholesaleDispatchImg from '@/src/assets/images/storefront_wholesale_dispatch_1796245485823.jpg';

interface BagItem {
  key: string;
  product: StorefrontProductDto;
  variant?: StorefrontProductVariantDto;
  saleMode: 'retail' | 'wholesale';
  qty: number;
  unitPrice: number;
  unitLabel: string;
}

interface HeroSlide {
  id: string;
  kicker: string;
  headlineTop: string;
  headlineAccent: string;
  subtitle: string;
  image: string;
  priceText?: string;
  originalPriceText?: string;
  discountBadge?: string;
  stockNote?: string;
  product?: StorefrontProductDto;
}

const FALLBACK_GALLERY = [heroEssentialsImg, heroElectronicsImg, lifestyleProductImg];
const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

function formatMoney(amount: number, currency: string): string {
  const n = Number(amount || 0);
  if (currency === 'USD') {
    return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${currency} ${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function getEffectiveUnitPrice(
  product: StorefrontProductDto,
  saleMode: 'retail' | 'wholesale',
  variant?: StorefrontProductVariantDto
): { finalPrice: number; basePrice: number; hasDiscount: boolean; discountLabel?: string } {
  const rawBase =
    saleMode === 'wholesale'
      ? Number(variant?.wholesalePrice ?? product.wholesalePrice ?? product.price ?? 0)
      : Number(variant?.price ?? product.price ?? 0);

  let finalPrice = rawBase;
  let discountLabel: string | undefined;

  if (product.discountType === 'percent' && product.discountValue > 0) {
    finalPrice = Math.max(0, +(rawBase * (1 - product.discountValue / 100)).toFixed(2));
    discountLabel = `${Math.round(product.discountValue)}% OFF`;
  } else if (product.discountType === 'fixed' && product.discountValue > 0) {
    finalPrice = Math.max(0, +(rawBase - product.discountValue).toFixed(2));
    const pct = rawBase > 0 ? Math.round((product.discountValue / rawBase) * 100) : 0;
    discountLabel = pct > 0 ? `${pct}% OFF` : 'SALE';
  }

  return {
    finalPrice,
    basePrice: rawBase,
    hasDiscount: finalPrice < rawBase - 0.005,
    discountLabel,
  };
}

function pickProductImage(product: StorefrontProductDto, fallbackIndex: number): string {
  if (product.image && product.image.trim()) return product.image;
  if (product.images && product.images.length > 0 && product.images[0]) return product.images[0];
  return FALLBACK_GALLERY[fallbackIndex % FALLBACK_GALLERY.length];
}

function cleanPhoneForWhatsApp(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function StorefrontPage() {
  const { storeId = '' } = useParams<{ storeId: string }>();
  const [data, setData] = useState<StorefrontDataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Storefront interaction states
  const [slideIdx, setSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [priceChannel, setPriceChannel] = useState<'retail' | 'wholesale'>('retail');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState<'showroom' | 'dispatch'>('showroom');
  const [highlightPage, setHighlightPage] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // PDP Modal
  const [activeProduct, setActiveProduct] = useState<StorefrontProductDto | null>(null);
  const [pdpVariantId, setPdpVariantId] = useState<string>('');
  const [pdpSaleMode, setPdpSaleMode] = useState<'retail' | 'wholesale'>('retail');
  const [pdpQty, setPdpQty] = useState<number>(1);

  // Cart / Bag Drawer
  const [bagOpen, setBagOpen] = useState(false);
  const [bag, setBag] = useState<BagItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'zaad' | 'edahab' | 'bank'>('cash');
  const [orderNotes, setOrderNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<StorefrontOrderResponse['order'] | null>(null);

  // Track Order Modal
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackNumber, setTrackNumber] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<{
    orderNumber: string;
    date: string;
    total: number;
    currency: string;
    paymentStatus: string;
    orderStatus: string;
    itemsCount: number;
  } | null>(null);
  const [trackError, setTrackError] = useState('');

  // Bulk Quote Modal
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteName, setQuoteName] = useState('');
  const [quotePhone, setQuotePhone] = useState('');
  const [quoteDetails, setQuoteDetails] = useState('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Inline Contact Form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('Retail Product Order');
  const [contactMessage, setContactMessage] = useState('');
  const [submittingContact, setSubmittingContact] = useState(false);

  // Footer Newsletter
  const [subEmail, setSubEmail] = useState('');
  const [submittingSub, setSubmittingSub] = useState(false);

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setSlideIdx(0);
    setSelectedCategory('all');
    setSearchQuery('');
    setBag([]);
    setConfirmedOrder(null);
    setShowAllProducts(false);

    publicApi
      .getStore(storeId)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load storefront.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [storeId]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    (data?.categories || []).forEach((c) => map.set(c.id, c.name));
    return map;
  }, [data]);

  const hasWholesaleProducts = useMemo(
    () => (data?.products || []).some((p) => p.sellingType === 'wholesale' || p.sellingType === 'both'),
    [data]
  );

  const featuredBrands = useMemo(() => {
    const map = new Map<string, { name: string; country?: string; productCount: number }>();
    (data?.brands || []).forEach((b) => {
      const clean = b.name.trim();
      if (!clean) return;
      map.set(clean.toLowerCase(), { name: clean, country: b.country, productCount: 0 });
    });
    (data?.products || []).forEach((p) => {
      const clean = (p.brand || p.manufacturer || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.productCount += 1;
      } else {
        map.set(key, { name: clean, productCount: 1 });
      }
    });
    return Array.from(map.values()).slice(0, 8);
  }, [data]);

  const heroSlides = useMemo<HeroSlide[]>(() => {
    if (!data) return [];
    const currency = data.store.currency || 'USD';
    const activeProducts = data.products;

    if (activeProducts.length > 0) {
      const prioritized = [...activeProducts].sort((a, b) => {
        const aScore = (a.image ? 4 : 0) + (a.discountValue > 0 ? 2 : 0) + (a.stock > 0 ? 1 : 0);
        const bScore = (b.image ? 4 : 0) + (b.discountValue > 0 ? 2 : 0) + (b.stock > 0 ? 1 : 0);
        return bScore - aScore;
      });

      return prioritized.slice(0, 5).map((p, idx) => {
        const catName = categoryMap.get(p.categoryId) || data.store.category;
        const { finalPrice, basePrice, hasDiscount, discountLabel } = getEffectiveUnitPrice(p, 'retail');
        const words = p.name.trim().split(/\s+/);
        const splitAt = Math.max(1, Math.ceil(words.length / 2));
        const headlineTop = words.length > 1 ? words.slice(0, splitAt).join(' ') : p.name;
        const headlineAccent = words.length > 1 ? words.slice(splitAt).join(' ') : catName;

        return {
          id: p.id,
          kicker: [catName, p.brand].filter(Boolean).join(' · ') || 'Featured Product',
          headlineTop,
          headlineAccent,
          subtitle:
            p.description?.trim() ||
            `Trusted ${p.name} stocked by ${data.store.name} in ${data.store.city}. Available for retail and wholesale delivery.`,
          image: pickProductImage(p, idx),
          priceText: formatMoney(finalPrice, currency),
          originalPriceText: hasDiscount ? formatMoney(basePrice, currency) : undefined,
          discountBadge: discountLabel || (p.stock > 0 ? 'IN STOCK' : 'FEATURED'),
          stockNote:
            !p.trackInventory || p.stock > 5
              ? `Ready in ${p.unit}`
              : p.stock > 0
              ? `Only ${p.stock} ${p.unit} left`
              : 'Available on Request',
          product: p,
        };
      });
    }

    return [
      {
        id: 'promo-1',
        kicker: `${data.store.category} · ${data.store.city}`,
        headlineTop: `${data.store.name}`,
        headlineAccent: 'Retail & Wholesale',
        subtitle:
          data.store.description ||
          `Trusted retail & wholesale supply, genuine products, and fast delivery straight to your doorstep in ${data.store.city}.`,
        image: companyShowroomImg,
        discountBadge: 'VERIFIED STORE',
        stockNote: `${data.branches.length || 1} Branch Location(s)`,
      },
      {
        id: 'promo-2',
        kicker: 'Volume & Carton Supply',
        headlineTop: 'Quality Goods',
        headlineAccent: 'Wholesale Value',
        subtitle: `Shop single units or bulk cartons with transparent ${currency} pricing and ZAAD, eDahab, Bank Transfer, or Cash checkout.`,
        image: wholesaleDispatchImg,
        discountBadge: 'BULK & RETAIL',
        stockNote: `Currency: ${currency}`,
      },
      {
        id: 'promo-3',
        kicker: 'Direct Branch Fulfillment',
        headlineTop: 'Order Online',
        headlineAccent: 'Same-Day Dispatch',
        subtitle: `Reach our team in ${data.store.city} for instant order confirmation, branch pickup, and scheduled B2B restocking.`,
        image: lifestyleProductImg,
        discountBadge: 'DIRECT SERVICE',
        stockNote: data.store.phone || data.store.email,
      },
    ];
  }, [data, categoryMap]);

  useEffect(() => {
    if (heroSlides.length <= 1 || sliderPaused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, sliderPaused]);

  const filteredProducts = useMemo(() => {
    const items = data?.products || [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (priceChannel === 'wholesale' && p.sellingType === 'retail') return false;
      if (priceChannel === 'retail' && p.sellingType === 'wholesale') return false;
      if (!q) return true;
      const cat = (categoryMap.get(p.categoryId) || '').toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        cat.includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [data, selectedCategory, priceChannel, searchQuery, categoryMap]);

  const visibleProducts = useMemo(() => {
    if (showAllProducts || selectedCategory !== 'all' || searchQuery.trim()) {
      return filteredProducts;
    }
    return filteredProducts.slice(0, 10);
  }, [filteredProducts, showAllProducts, selectedCategory, searchQuery]);

  const bagCount = useMemo(() => bag.reduce((sum, item) => sum + item.qty, 0), [bag]);
  const bagSubtotal = useMemo(
    () => bag.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [bag]
  );

  const openProductModal = (product: StorefrontProductDto) => {
    setActiveProduct(product);
    setPdpVariantId(product.variants[0]?.id || '');
    setPdpSaleMode(
      product.sellingType === 'wholesale'
        ? 'wholesale'
        : priceChannel === 'wholesale' && product.sellingType !== 'retail'
        ? 'wholesale'
        : 'retail'
    );
    setPdpQty(1);
  };

  const addToBag = (
    product: StorefrontProductDto,
    qty = 1,
    saleMode: 'retail' | 'wholesale' = 'retail',
    variant?: StorefrontProductVariantDto
  ) => {
    const { finalPrice } = getEffectiveUnitPrice(product, saleMode, variant);
    const unitLabel =
      saleMode === 'wholesale'
        ? product.wholesaleUnit || product.unit || 'ctn'
        : product.unit || 'pc';
    const key = `${product.id}__${variant?.id || 'base'}__${saleMode}`;

    setBag((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return next;
      }
      return [
        ...prev,
        {
          key,
          product,
          variant,
          saleMode,
          qty,
          unitPrice: finalPrice,
          unitLabel,
        },
      ];
    });
    setConfirmedOrder(null);
    toast.success(`Added ${product.name} to Cart`);
  };

  const updateBagQty = (key: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0)
    );
  };

  const removeBagItem = (key: string) => {
    setBag((prev) => prev.filter((item) => item.key !== key));
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || bag.length === 0) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      toast.error('Please enter your name and phone number.');
      return;
    }
    setSubmittingOrder(true);
    try {
      const res = await publicApi.submitStoreOrder(data.store.id, {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryAddress: deliveryAddress.trim(),
        paymentMethod,
        notes: orderNotes.trim(),
        items: bag.map((item) => ({
          productId: item.product.id,
          qty: item.qty,
          saleMode: item.saleMode,
          variantId: item.variant?.id,
        })),
      });
      setConfirmedOrder(res.order);
      setTrackNumber(res.order.orderNumber);
      setBag([]);
      setOrderNotes('');
      toast.success(`Order ${res.order.orderNumber} sent to ${data.store.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit order.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !trackNumber.trim()) return;
    setTrackingLoading(true);
    setTrackError('');
    setTrackedOrder(null);
    try {
      const res = await publicApi.trackStoreOrder(data.store.id, trackNumber.trim());
      setTrackedOrder(res.order);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !quoteName.trim() || !quotePhone.trim() || !quoteDetails.trim()) return;
    setSubmittingQuote(true);
    try {
      await publicApi.submitContact({
        name: quoteName.trim(),
        email: data.store.email || 'storefront@ganacsipro.com',
        phone: quotePhone.trim(),
        businessName: data.store.name,
        topic: `Wholesale / Service Request for ${data.store.name}`,
        message: quoteDetails.trim(),
      });
      setQuoteOpen(false);
      setQuoteDetails('');
      toast.success(`Request submitted to ${data.store.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send request.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) return;
    setSubmittingContact(true);
    try {
      await publicApi.submitContact({
        name: contactName.trim(),
        email: contactEmail.trim(),
        phone: '',
        businessName: data.store.name,
        topic: `${contactTopic} — ${data.store.name}`,
        message: contactMessage.trim(),
      });
      setContactName('');
      setContactEmail('');
      setContactMessage('');
      toast.success(`Message sent directly to ${data.store.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmittingContact(false);
    }
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !subEmail.trim()) return;
    setSubmittingSub(true);
    try {
      await publicApi.submitContact({
        name: `${data.store.name} Subscriber`,
        email: subEmail.trim(),
        businessName: data.store.name,
        topic: 'Storefront Offers Subscription',
        message: `Subscribed for wholesale & retail offers from ${data.store.name}.`,
      });
      setSubEmail('');
      toast.success(`Subscribed to ${data.store.name} updates`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to subscribe.');
    } finally {
      setSubmittingSub(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F9FBFF] text-[#0B2353] flex flex-col">
        <header className="h-16 border-b border-[#EEF2F8] bg-white px-6 flex items-center justify-between">
          <div className="h-8 w-44 rounded-lg bg-slate-100 animate-pulse" />
          <div className="h-8 w-80 rounded-full bg-slate-100 animate-pulse hidden md:block" />
          <div className="h-9 w-28 rounded-full bg-slate-100 animate-pulse" />
        </header>
        <div className="max-w-[1240px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
          <div className="h-[420px] rounded-3xl bg-white border border-[#EAEFF7] animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-44 rounded-2xl bg-white border border-[#EAEFF7] animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F9FBFF] text-[#0B2353] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-[#EAEFF7] bg-white p-8 text-center space-y-5 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
            <Store className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-heading text-xl font-extrabold text-[#0B2353]">
              Storefront Unavailable
            </h1>
            <p className="text-sm text-slate-600">
              {error || 'This verified merchant storefront could not be found.'}
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-fg)] text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to GanacsiPro</span>
          </Link>
        </div>
      </div>
    );
  }

  const { store, branches, categories, products, services = [] } = data;
  const activeSlide = heroSlides[slideIdx] || heroSlides[0];
  const currency = store.currency || 'USD';
  const whatsappDigits = cleanPhoneForWhatsApp(store.phone || '');

  const availablePayments = [
    store.enabledPaymentMethods?.cash !== false && { id: 'cash' as const, label: 'Cash on Delivery' },
    store.enabledPaymentMethods?.zaad !== false && { id: 'zaad' as const, label: 'ZAAD Service' },
    store.enabledPaymentMethods?.edahab !== false && { id: 'edahab' as const, label: 'eDahab' },
    store.enabledPaymentMethods?.bank !== false && { id: 'bank' as const, label: 'Bank Transfer' },
  ].filter(Boolean) as { id: 'cash' | 'zaad' | 'edahab' | 'bank'; label: string }[];

  const displayCategories = categories.filter((c) =>
    products.length > 0 ? products.some((p) => p.categoryId === c.id) : true
  );

  const storefrontServices =
    services.length > 0
      ? services.slice(0, 4).map((sv, idx) => ({
          id: sv.id,
          title: sv.name,
          subtitle: sv.category || 'Store Service',
          description: sv.description || `Available through ${store.name} in ${store.city}.`,
          meta: sv.price > 0 ? formatMoney(sv.price, currency) : 'Available Now',
          iconStyle:
            idx === 0
              ? 'bg-[#FFF1E8] text-[#FF5A00]'
              : idx === 1
              ? 'bg-[#EFF6FF] text-[#2563EB]'
              : idx === 2
              ? 'bg-[#ECFDF5] text-[#059669]'
              : 'bg-[#F5F3FF] text-[#7C3AED]',
        }))
      : [
          {
            id: 'srv-delivery',
            title: 'Express Local Delivery',
            subtitle: 'Same-Day Dispatch',
            description: `Fast door-to-door courier delivery across ${store.city} straight from our stockrooms.`,
            meta: `${branches.length || 1} Branch Hub(s)`,
            iconStyle: 'bg-[#FFF1E8] text-[#FF5A00]',
          },
          {
            id: 'srv-wholesale',
            title: 'Wholesale & B2B Supply',
            subtitle: 'Carton & Bulk Orders',
            description:
              'Dedicated volume pricing, carton packaging, and scheduled restocks for shops and offices.',
            meta: 'Bulk Rates',
            iconStyle: 'bg-[#EFF6FF] text-[#2563EB]',
          },
          {
            id: 'srv-pickup',
            title: 'In-Store Counter Pickup',
            subtitle: 'Click & Collect',
            description: `Reserve items online and inspect or collect them directly at ${store.name} counters.`,
            meta: store.city,
            iconStyle: 'bg-[#ECFDF5] text-[#059669]',
          },
          {
            id: 'srv-payments',
            title: 'Flexible Settlement',
            subtitle: 'Verified Payments',
            description: `Pay seamlessly using ${availablePayments.map((p) => p.label).join(', ')}.`,
            meta: currency,
            iconStyle: 'bg-[#F5F3FF] text-[#7C3AED]',
          },
        ];

  const highlightPages = [
    [
      {
        code: '01',
        title: `Direct Branch Fulfillment in ${store.city}`,
        role: 'Logistics & Dispatch',
        text: `Every item ordered on this storefront connects straight to ${store.name}'s active branch inventory for rapid preparation.`,
      },
      {
        code: '02',
        title: 'Dual Retail & Wholesale Rates',
        role: 'Transparent Pricing',
        text: `Switch smoothly between individual retail pieces and bulk wholesale carton packs in ${currency}.`,
      },
      {
        code: '03',
        title: 'Local Mobile Money & Cash Checkout',
        role: 'Trusted Settlement',
        text: `Confirm orders quickly using ${availablePayments.map((p) => p.label).join(', ')} with instant order codes.`,
      },
    ],
    [
      {
        code: '04',
        title: 'Live Order Tracking Codes',
        role: 'WEB Reference Lookup',
        text: 'Check real-time confirmation and packing status anytime using your WEB-XXXXXX reference number.',
      },
      {
        code: '05',
        title: 'Dedicated Bulk Quotation Desk',
        role: 'Corporate & Resellers',
        text: 'Submit custom carton lists directly through Request Bulk Quote or WhatsApp for tailored pricing.',
      },
      {
        code: '06',
        title: 'Verified Business Identity',
        role: 'Powered by GanacsiPro',
        text: `${store.name} operates physical branches and verified merchant records backed by GanacsiPro.`,
      },
    ],
  ];

  const activeHighlightCards = highlightPages[highlightPage % highlightPages.length];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#FFFFFF] text-[#0B2353] flex flex-col overflow-x-hidden">
        {/* 1. TOP HEADER BAR (Matching Landing Page Template) */}
        <header className="sticky top-0 z-40 border-b border-[#EEF2F8] bg-white/95 backdrop-blur-md">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-6">
            {/* Brand Logo + Store Name */}
            <a href="#top" className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
              {store.logo && !brokenImages[`logo_${store.id}`] ? (
                <img
                  src={store.logo}
                  alt={store.name}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenImages((prev) => ({ ...prev, [`logo_${store.id}`]: true }))
                  }
                  className="w-10 h-10 rounded-xl object-contain border border-[#EAEFF7] bg-white p-0.5 shrink-0"
                />
              ) : (
                <span className="w-10 h-10 rounded-xl bg-[linear-gradient(135deg,var(--brand-primary-light),var(--brand-primary))] text-white flex items-center justify-center font-heading text-lg font-extrabold shrink-0 shadow-[0_8px_18px_-8px_var(--brand-primary-tint)]">
                  {store.name.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="leading-tight">
                <div className="font-heading text-sm sm:text-base font-extrabold tracking-tight text-[#0B2353] max-w-[165px] sm:max-w-[210px] truncate">
                  {store.name}
                </div>
                <div className="text-[11px] font-semibold text-[var(--brand-primary)] max-w-[165px] sm:max-w-[210px] truncate">
                  {store.category} · {store.city}
                </div>
              </div>
            </a>

            {/* Center Single-Line Navigation */}
            <nav className="hidden lg:flex items-center gap-6 text-[13px] font-semibold text-slate-600">
              {[
                { label: 'Home', href: '#top' },
                { label: 'About', href: '#about-store' },
                { label: 'Services', href: '#services' },
                { label: 'Catalog', href: '#catalog' },
                { label: 'Wholesale', href: '#wholesale-showcase' },
                { label: 'Contact', href: '#contact' },
              ].map((nav) => (
                <a
                  key={nav.label}
                  href={nav.href}
                  className="hover:text-[var(--brand-primary)] transition-colors whitespace-nowrap shrink-0"
                >
                  {nav.label}
                </a>
              ))}
            </nav>

            {/* Right Utility Actions & Primary Pill */}
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setTrackOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-full border border-[#DCE3EE] bg-white hover:border-[var(--brand-primary)] text-xs font-bold text-[#0B2353] cursor-pointer transition-colors whitespace-nowrap"
              >
                <PackageCheck className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                <span>Track Order</span>
              </button>

              <button
                type="button"
                onClick={() => setBagOpen(true)}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 min-h-[40px] rounded-full bg-[linear-gradient(90deg,var(--brand-primary-light),var(--brand-primary))] hover:brightness-95 text-[var(--brand-primary-fg)] text-xs font-bold shadow-[0_8px_18px_-8px_var(--brand-primary-tint)] cursor-pointer transition-all whitespace-nowrap"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>Cart ({bagCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle menu"
                aria-expanded={mobileMenuOpen}
                className="lg:hidden min-w-[42px] min-h-[42px] rounded-xl border border-[#DCE3EE] flex items-center justify-center text-[#0B2353] cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="lg:hidden border-t border-[#EEF2F8] bg-white px-4 py-4 space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="flex items-center bg-[#F9FBFF] border border-[#DCE3EE] rounded-full p-1 pl-3.5"
              >
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search in ${store.name}...`}
                  className="flex-1 bg-transparent text-xs text-[#0B2353] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Search store"
                  className="w-8 h-8 rounded-full bg-[var(--brand-primary)] text-white flex items-center justify-center"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                {[
                  { label: 'About Store', href: '#about-store' },
                  { label: 'Services', href: '#services' },
                  { label: 'Live Catalog', href: '#catalog' },
                  { label: 'Wholesale & Retail', href: '#wholesale-showcase' },
                  { label: 'How It Works', href: '#how-it-works' },
                  { label: 'Contact Us', href: '#contact' },
                ].map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 rounded-xl border border-[#EAEFF7] text-[#0B2353]"
                  >
                    {link.label}
                  </a>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setTrackOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="px-3 py-2.5 rounded-xl border border-[#EAEFF7] text-left text-[#0B2353]"
                >
                  Track Order
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuoteOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="px-3 py-2.5 rounded-xl border border-[#EAEFF7] text-left text-[var(--brand-primary)]"
                >
                  Request Bulk Quote
                </button>
              </div>
            </div>
          )}
        </header>

        <main id="top" className="flex-1">
          {/* 2. HERO SECTION (Matching Landing Page Template with Live Product Advertising Slider) */}
          <section
            className="relative overflow-hidden bg-[linear-gradient(145deg,#F3F8FF_0%,#FFFFFF_52%,#FFF1E6_100%)] pt-10 pb-14 sm:pt-14 sm:pb-18 lg:pt-16 lg:pb-20"
            onMouseEnter={() => setSliderPaused(true)}
            onMouseLeave={() => setSliderPaused(false)}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none hidden md:block absolute top-10 left-[44%] w-24 h-24 opacity-25 bg-[radial-gradient(#0B2353_1.5px,transparent_1.5px)] [background-size:12px_12px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none hidden lg:block absolute -top-24 -right-24 w-[440px] h-[440px] rounded-full border-[42px] border-[var(--brand-primary)]/15"
            />

            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
              {activeSlide && (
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
                      <span>
                        {activeSlide.kicker}
                        {activeSlide.stockNote ? ` · ${activeSlide.stockNote}` : ''}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <h1 className="font-heading text-[clamp(2.2rem,4.3vw,3.55rem)] font-extrabold tracking-tight leading-[1.06] text-[#0B2353] [text-wrap:balance]">
                        {activeSlide.headlineTop}{' '}
                        <span className="text-[var(--brand-primary)] block sm:inline">
                          {activeSlide.headlineAccent}
                        </span>
                      </h1>
                      <div className="font-heading text-base sm:text-lg font-bold text-[#0B2353]/85">
                        {store.name} · Official Online Storefront
                      </div>
                    </div>

                    <p className="text-[15px] sm:text-base text-slate-600 leading-relaxed max-w-[48ch]">
                      {activeSlide.subtitle}
                    </p>

                    <div className="flex flex-wrap items-center gap-3.5 pt-1">
                      {activeSlide.product ? (
                        <>
                          <button
                            type="button"
                            onClick={() => addToBag(activeSlide.product!, 1, 'retail')}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-full bg-[linear-gradient(90deg,var(--brand-primary-light),var(--brand-primary))] hover:brightness-95 text-[var(--brand-primary-fg)] text-xs sm:text-sm font-bold shadow-[0_14px_28px_-12px_var(--brand-primary-tint)] cursor-pointer transition-all whitespace-nowrap shrink-0"
                          >
                            <span>
                              Add to Cart
                              {activeSlide.priceText ? ` · ${activeSlide.priceText}` : ''}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openProductModal(activeSlide.product!)}
                            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-full border border-[#DCE3EE] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>View Product</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <a
                            href="#catalog"
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-full bg-[linear-gradient(90deg,var(--brand-primary-light),var(--brand-primary))] hover:brightness-95 text-[var(--brand-primary-fg)] text-xs sm:text-sm font-bold shadow-[0_14px_28px_-12px_var(--brand-primary-tint)] transition-all whitespace-nowrap shrink-0"
                          >
                            <span>Explore Catalog</span>
                            <ArrowRight className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setQuoteOpen(true)}
                            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-full border border-[#DCE3EE] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>Request Bulk Quote</span>
                          </button>
                        </>
                      )}
                    </div>

                    {/* 4 Hero Stat Cards matching Landing Page Template */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
                      {[
                        {
                          icon: Briefcase,
                          value: products.length > 0 ? `${products.length}+` : 'Active',
                          label: 'Catalog Items',
                        },
                        {
                          icon: Users,
                          value: String(branches.length || 1),
                          label: 'Branch Hubs',
                        },
                        {
                          icon: Award,
                          value: String(availablePayments.length),
                          label: 'Pay Options',
                        },
                        {
                          icon: Layers,
                          value: `${featuredBrands.length || displayCategories.length || 1}+`,
                          label: featuredBrands.length > 0 ? 'Brands' : 'Departments',
                        },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="rounded-2xl border border-[#EAEFF7] bg-white/95 p-3.5 text-center space-y-1 shadow-[0_12px_24px_-18px_rgba(11,35,83,0.18)]"
                        >
                          <span className="w-8 h-8 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
                            <stat.icon className="w-4 h-4" />
                          </span>
                          <div className="font-heading text-lg font-extrabold text-[#0B2353] tabular-nums leading-tight pt-0.5">
                            {stat.value}
                          </div>
                          <div className="text-[11px] font-medium text-slate-500 truncate">
                            {stat.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>

                  {/* Right Column: Hero Product Slider Pedestal + Floating Badges */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT }}
                    className="lg:col-span-6 relative flex items-center justify-center"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute w-[88%] h-[88%] rounded-full bg-[radial-gradient(circle,rgba(255,90,0,0.2)_0%,rgba(255,90,0,0)_68%)]"
                    />

                    <div className="relative w-full">
                      <div className="rounded-3xl border border-white/80 bg-white shadow-[0_28px_65px_-22px_rgba(11,35,83,0.28)] overflow-hidden">
                        <div className="aspect-[16/10] sm:aspect-[4/3] bg-[var(--brand-primary-soft)] relative overflow-hidden">
                          {!brokenImages[`hero_${activeSlide.id}`] ? (
                            <img
                              key={activeSlide.id}
                              src={activeSlide.image}
                              alt={activeSlide.headlineTop}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [`hero_${activeSlide.id}`]: true,
                                }))
                              }
                              className="w-full h-full object-cover transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center gap-3 text-[var(--brand-primary)]">
                              <Package className="w-12 h-12" />
                              <div className="font-heading text-lg font-bold text-[#0B2353]">
                                {activeSlide.headlineTop} {activeSlide.headlineAccent}
                              </div>
                            </div>
                          )}

                          {activeSlide.discountBadge && (
                            <div className="absolute top-4 left-4 px-3 py-1 rounded-md bg-[var(--brand-primary)] text-white text-[11px] font-bold tracking-wide shadow-sm">
                              {activeSlide.discountBadge}
                            </div>
                          )}

                          {heroSlides.length > 1 && (
                            <div className="absolute top-4 right-4 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setSlideIdx(
                                    (prev) => (prev - 1 + heroSlides.length) % heroSlides.length
                                  )
                                }
                                aria-label="Previous advertised product"
                                className="w-9 h-9 rounded-full bg-white/95 hover:bg-white border border-[#EAEFF7] text-[#0B2353] flex items-center justify-center shadow-xs cursor-pointer"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setSlideIdx((prev) => (prev + 1) % heroSlides.length)}
                                aria-label="Next advertised product"
                                className="w-9 h-9 rounded-full bg-white/95 hover:bg-white border border-[#EAEFF7] text-[#0B2353] flex items-center justify-center shadow-xs cursor-pointer"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Slider Footer Info Bar */}
                        <div className="p-4 sm:p-5 bg-white border-t border-[#EEF2F8] flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-heading text-sm font-extrabold text-[#0B2353] truncate">
                              {activeSlide.product ? activeSlide.product.name : store.name}
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-2">
                              {activeSlide.priceText ? (
                                <>
                                  <span className="font-extrabold text-[var(--brand-primary)] tabular-nums">
                                    {activeSlide.priceText}
                                  </span>
                                  {activeSlide.originalPriceText && (
                                    <span className="line-through text-slate-400 tabular-nums">
                                      {activeSlide.originalPriceText}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span>{store.tagline}</span>
                              )}
                            </div>
                          </div>

                          {heroSlides.length > 1 && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {heroSlides.map((s, idx) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => setSlideIdx(idx)}
                                  aria-label={`Slide ${idx + 1}`}
                                  className={`h-2 rounded-full transition-all cursor-pointer ${
                                    idx === slideIdx
                                      ? 'w-7 bg-[var(--brand-primary)]'
                                      : 'w-2 bg-slate-200 hover:bg-slate-300'
                                  }`}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Floating Card Top-Right */}
                      <motion.div
                        animate={{ y: [0, -6, 0] }}
                        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                        className="hidden sm:flex items-center gap-2.5 absolute -top-4 left-4 z-20 rounded-2xl border border-[#ECEEF2] bg-white px-3.5 py-2.5 shadow-[0_16px_32px_-16px_rgba(11,35,83,0.22)]"
                      >
                        <span className="w-8 h-8 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
                          <TrendingUp className="w-4 h-4" />
                        </span>
                        <div className="leading-tight">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            RETAIL &amp; WHOLESALE
                          </div>
                          <div className="text-xs font-extrabold text-[#0B2353]">{store.city}</div>
                        </div>
                      </motion.div>

                      {/* Floating Card Bottom-Right */}
                      <motion.div
                        animate={{ y: [0, 5, 0] }}
                        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.35 }}
                        className="hidden sm:flex items-center gap-2.5 absolute -bottom-4 right-5 z-20 rounded-2xl border border-[#ECEEF2] bg-white px-3.5 py-2.5 shadow-[0_16px_32px_-16px_rgba(11,35,83,0.22)]"
                      >
                        <span className="w-8 h-8 rounded-xl bg-[#EEF4FF] text-[#0B2353] flex items-center justify-center">
                          <Truck className="w-4 h-4" />
                        </span>
                        <div className="leading-tight">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            FAST DISPATCH
                          </div>
                          <div className="text-xs font-extrabold text-[#0B2353]">
                            {currency} · Verified Stock
                          </div>
                        </div>
                      </motion.div>
                    </div>
                  </motion.div>
                </div>
              )}
            </div>
          </section>

          {/* 3. ABOUT STORE — SPLIT EDITORIAL + 2x2 PILLARS (Matching Landing Page Section 2) */}
          <section id="about-store" className="bg-white py-14 sm:py-20 border-t border-[#F0F3F8]">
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
                    <span>ABOUT {store.name}</span>
                  </div>
                  <h2 className="font-heading text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#0B2353] leading-tight [text-wrap:balance]">
                    Trusted Supply,{' '}
                    <span className="text-[var(--brand-primary)] block sm:inline">
                      Quality &amp; Value
                    </span>
                  </h2>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">{store.description}</p>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQuoteOpen(true)}
                    className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[linear-gradient(90deg,var(--brand-primary-light),var(--brand-primary))] hover:brightness-95 text-[var(--brand-primary-fg)] text-xs font-bold shadow-[0_12px_24px_-12px_var(--brand-primary-tint)] cursor-pointer transition-all"
                  >
                    <span>Request Bulk Quote</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {whatsappDigits && (
                    <a
                      href={`https://wa.me/${whatsappDigits}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-full border border-[#DCE3EE] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] text-xs font-bold transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </motion.div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  {
                    icon: Lightbulb,
                    title: 'Verified Genuine Stock',
                    desc: `Every product listed by ${store.name} is backed by real physical inventory in ${store.city}.`,
                  },
                  {
                    icon: Target,
                    title: 'Retail & Wholesale Rates',
                    desc: `Transparent ${currency} unit and carton pricing tailored for households and trade buyers.`,
                  },
                  {
                    icon: Clock,
                    title: 'Same-Day Preparation',
                    desc: 'Online orders go straight to our store desk for fast local delivery or pickup.',
                  },
                  {
                    icon: Heart,
                    title: 'Direct Branch Care',
                    desc: `Backed by ${branches.length || 1} verified location(s) and direct store phone support.`,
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

          {/* 4. OUR SERVICES — WHAT WE DO (Matching Landing Page Section 3) */}
          <section id="services" className="bg-[#F9FBFF] py-14 sm:py-18 border-t border-[#EEF2F8]">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-9">
              <div className="text-center space-y-1.5">
                <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[var(--brand-primary)]">
                  — OUR SERVICES —
                </div>
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353]">
                  What {store.name} Delivers
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {storefrontServices.map((srv, idx) => (
                  <motion.div
                    key={srv.id}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE_OUT }}
                    className="group rounded-2xl border border-[#EAEFF7] bg-white p-6 text-center flex flex-col items-center justify-between gap-5 hover:-translate-y-1 hover:border-[var(--brand-primary)]/45 hover:shadow-[0_18px_36px_-22px_rgba(11,35,83,0.2)] transition-all duration-200"
                  >
                    <div className="space-y-4 flex flex-col items-center">
                      <span
                        className={`w-13 h-13 rounded-full flex items-center justify-center ${srv.iconStyle}`}
                      >
                        <Wrench className="w-6 h-6" />
                      </span>
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-[var(--brand-primary)]">
                          {srv.subtitle}
                        </div>
                        <h3 className="font-heading text-base font-extrabold text-[#0B2353]">
                          {srv.title}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{srv.description}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setQuoteOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-primary)] hover:underline cursor-pointer"
                    >
                      <span>{srv.meta} · Ask</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>

          {/* 5. WHOLESALE & RETAIL SHOWCASE (Matching Landing Page Dashboard Showcase) */}
          <section
            id="wholesale-showcase"
            className="bg-white py-16 sm:py-20 border-t border-[#EEF2F8]"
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
                    <span>RETAIL &amp; WHOLESALE CHANNELS</span>
                  </div>
                  <h2 className="font-heading text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#0B2353] leading-tight [text-wrap:balance]">
                    Flexible Supply &amp; Showroom Stock at Your Fingertips
                  </h2>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">
                  Order single retail items for home use or switch to Wholesale mode for bulk carton pricing and scheduled business restocking across {store.city}.
                </p>

                <ul className="space-y-2.5 text-xs sm:text-sm font-semibold text-[#0B2353]">
                  {[
                    'Single-Unit Retail & Carton Pack Conversions',
                    `Multi-Channel Checkout (${availablePayments.map((p) => p.label).join(', ')})`,
                    'Direct Branch Dispatch & Live WEB Tracking',
                  ].map((bullet) => (
                    <li key={bullet} className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[var(--brand-primary)] shrink-0" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPriceChannel('retail');
                      setShowAllProducts(true);
                      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[linear-gradient(90deg,var(--brand-primary-light),var(--brand-primary))] hover:brightness-95 text-[var(--brand-primary-fg)] text-xs font-bold shadow-[0_12px_24px_-12px_var(--brand-primary-tint)] cursor-pointer transition-all"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Shop Retail</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPriceChannel('wholesale');
                      setShowAllProducts(true);
                      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-full border border-[#DCE3EE] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Boxes className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                    <span>Switch to Wholesale</span>
                  </button>
                </div>
              </motion.div>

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
                      onClick={() => setShowcaseMode('showroom')}
                      className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                        showcaseMode === 'showroom'
                          ? 'bg-[var(--brand-primary)] text-white'
                          : 'text-slate-600 hover:text-[#0B2353]'
                      }`}
                    >
                      Retail Showroom
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowcaseMode('dispatch')}
                      className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                        showcaseMode === 'dispatch'
                          ? 'bg-[var(--brand-primary)] text-white'
                          : 'text-slate-600 hover:text-[#0B2353]'
                      }`}
                    >
                      Wholesale Hub
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                  <div className="sm:col-span-9 rounded-3xl border border-[#EAEFF7] bg-[#F9FBFF] p-3 shadow-[0_24px_50px_-24px_rgba(11,35,83,0.22)] overflow-hidden">
                    <img
                      src={showcaseMode === 'showroom' ? companyShowroomImg : wholesaleDispatchImg}
                      alt={`${store.name} ${showcaseMode}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-[270px] sm:h-[340px] object-cover rounded-2xl block"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setShowcaseMode((prev) => (prev === 'showroom' ? 'dispatch' : 'showroom'))
                    }
                    className="sm:col-span-3 rounded-3xl border border-[#EAEFF7] bg-[#0B2353] text-white p-2.5 flex flex-col justify-between gap-2.5 text-left hover:border-[var(--brand-primary)] transition-colors cursor-pointer group overflow-hidden"
                  >
                    <div className="w-full h-36 sm:h-52 rounded-2xl overflow-hidden bg-white">
                      <img
                        src={showcaseMode === 'showroom' ? wholesaleDispatchImg : companyShowroomImg}
                        alt="Switch storefront view"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="px-1.5 pb-1 space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--brand-primary-light)]">
                        {showcaseMode === 'showroom' ? 'B2B CARTONS' : 'SHOWROOM'}
                      </div>
                      <div className="text-xs font-bold leading-snug">Switch View →</div>
                    </div>
                  </button>
                </div>
              </motion.div>
            </div>
          </section>

          {/* 6. LIVE PRODUCT CATALOG, CATEGORIES & BRANDS */}
          <section id="catalog" className="bg-[#F9FBFF] py-14 sm:py-18 border-t border-[#EEF2F8]">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              {/* Category Tiles */}
              {displayCategories.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="font-heading text-lg sm:text-xl font-extrabold text-[#0B2353]">
                      Shop by Category
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('all');
                        setShowAllProducts(true);
                      }}
                      className="text-xs font-bold text-[var(--brand-primary)] hover:underline cursor-pointer"
                    >
                      View all →
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`rounded-2xl border p-4 flex flex-col items-center text-center gap-2 transition-all cursor-pointer ${
                        selectedCategory === 'all'
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                          : 'border-[#EAEFF7] bg-white hover:border-[var(--brand-primary)]/45'
                      }`}
                    >
                      <span className="w-11 h-11 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center">
                        <Store className="w-5 h-5" />
                      </span>
                      <span className="text-xs font-bold text-[#0B2353]">All Products</span>
                    </button>

                    {displayCategories.slice(0, 5).map((cat) => {
                      const active = selectedCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedCategory(cat.id)}
                          className={`rounded-2xl border p-4 flex flex-col items-center text-center gap-2 transition-all cursor-pointer ${
                            active
                              ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                              : 'border-[#EAEFF7] bg-white hover:border-[var(--brand-primary)]/45'
                          }`}
                        >
                          {cat.image ? (
                            <img
                              src={cat.image}
                              alt={cat.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-2xl object-cover bg-white"
                            />
                          ) : (
                            <span className="w-11 h-11 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center text-lg">
                              {cat.emoji || <Package className="w-5 h-5" />}
                            </span>
                          )}
                          <span className="text-xs font-bold text-[#0B2353] line-clamp-1">
                            {cat.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Catalog Filter Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-[#0B2353]">
                    {selectedCategory === 'all'
                      ? 'Store Catalog'
                      : categoryMap.get(selectedCategory) || 'Catalog'}
                  </h2>

                  {hasWholesaleProducts && (
                    <div className="inline-flex items-center p-1 rounded-full border border-[#DCE3EE] bg-white">
                      <button
                        type="button"
                        onClick={() => setPriceChannel('retail')}
                        className={`px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                          priceChannel === 'retail'
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'text-slate-600'
                        }`}
                      >
                        Retail
                      </button>
                      <button
                        type="button"
                        onClick={() => setPriceChannel('wholesale')}
                        className={`px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                          priceChannel === 'wholesale'
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'text-slate-600'
                        }`}
                      >
                        Wholesale
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center bg-white border border-[#DCE3EE] focus-within:border-[var(--brand-primary)] rounded-full px-3.5 h-10 w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search product or brand..."
                      className="flex-1 bg-transparent text-xs text-[#0B2353] placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllProducts((v) => !v)}
                    className="text-xs font-bold text-[var(--brand-primary)] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {showAllProducts ? 'Show Featured' : `View all (${filteredProducts.length})`}
                  </button>
                </div>
              </div>

              {/* Products Grid */}
              {products.length === 0 ? (
                <div className="rounded-3xl border border-[#EAEFF7] bg-white p-10 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center mx-auto">
                    <Package className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h3 className="font-heading text-base font-extrabold text-[#0B2353]">
                      Store Catalog Updating
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {store.name} is an active verified business on GanacsiPro. Products published from their workspace appear here automatically for online ordering.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuoteOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--brand-primary)] text-white text-xs font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Request Product List</span>
                  </button>
                </div>
              ) : visibleProducts.length === 0 ? (
                <div className="rounded-2xl border border-[#EAEFF7] bg-white p-10 text-center space-y-3">
                  <div className="font-heading text-sm font-bold text-[#0B2353]">
                    No matching products found
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                    }}
                    className="px-4 py-2 rounded-full border border-[#DCE3EE] text-xs font-bold text-[var(--brand-primary)] cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {visibleProducts.map((product, idx) => {
                    const imgSrc = pickProductImage(product, idx);
                    const catName = categoryMap.get(product.categoryId) || store.category;
                    const saleMode =
                      priceChannel === 'wholesale' && product.sellingType !== 'retail'
                        ? 'wholesale'
                        : product.sellingType === 'wholesale'
                        ? 'wholesale'
                        : 'retail';
                    const { finalPrice, basePrice, hasDiscount, discountLabel } =
                      getEffectiveUnitPrice(product, saleMode);
                    const unitLabel =
                      saleMode === 'wholesale'
                        ? product.wholesaleUnit || product.unit || 'ctn'
                        : product.unit || 'pc';
                    const outOfStock = product.trackInventory && product.stock <= 0;

                    return (
                      <article
                        key={product.id}
                        className="group rounded-2xl border border-[#EAEFF7] bg-white p-3.5 flex flex-col justify-between gap-3 hover:-translate-y-0.5 hover:border-[var(--brand-primary)]/45 hover:shadow-[0_16px_32px_-18px_rgba(11,35,83,0.18)] transition-all duration-200"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => openProductModal(product)}
                            className="relative w-full aspect-square rounded-xl bg-[#F9FBFF] border border-[#F0F3F8] overflow-hidden block cursor-pointer"
                          >
                            {!brokenImages[`prod_${product.id}`] ? (
                              <img
                                src={imgSrc}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenImages((prev) => ({
                                    ...prev,
                                    [`prod_${product.id}`]: true,
                                  }))
                                }
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-[var(--brand-primary)]/60 gap-1">
                                <Package className="w-7 h-7" />
                                <span className="text-[11px] font-medium text-slate-500 line-clamp-1">
                                  {product.name}
                                </span>
                              </div>
                            )}

                            {discountLabel ? (
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[var(--brand-primary)] text-white text-[10px] font-bold">
                                {discountLabel}
                              </span>
                            ) : outOfStock ? (
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#0B2353] text-white text-[10px] font-bold">
                                OUT OF STOCK
                              </span>
                            ) : null}
                          </button>

                          <div className="pt-3 space-y-1">
                            <button
                              type="button"
                              onClick={() => openProductModal(product)}
                              className="text-left block w-full cursor-pointer"
                            >
                              <h3 className="font-heading text-xs sm:text-[13px] font-extrabold text-[#0B2353] group-hover:text-[var(--brand-primary)] line-clamp-1">
                                {product.name}
                              </h3>
                            </button>
                            <div className="text-[11px] text-slate-500 line-clamp-1">
                              {[catName, unitLabel].filter(Boolean).join(' · ')}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-heading text-sm sm:text-[15px] font-extrabold text-[#0B2353] tabular-nums">
                              {formatMoney(finalPrice, currency)}
                            </span>
                            {hasDiscount && (
                              <span className="text-[11px] text-slate-400 line-through tabular-nums">
                                {formatMoney(basePrice, currency)}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => addToBag(product, 1, saleMode)}
                            aria-label={`Add ${product.name} to cart`}
                            className="w-9 h-9 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            <ShoppingCart className="w-4 h-4" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Brands Strip */}
              {featuredBrands.length > 0 && (
                <div className="rounded-2xl border border-[#EAEFF7] bg-white p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B2353]">
                      Brands Stocked by {store.name}
                    </div>
                    <span className="text-[11px] text-slate-500">Click brand to filter</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                    {featuredBrands.map((brand) => (
                      <button
                        key={brand.name}
                        type="button"
                        onClick={() => {
                          setSelectedCategory('all');
                          setSearchQuery(brand.name);
                          setShowAllProducts(true);
                        }}
                        className="rounded-xl border border-[#EAEFF7] bg-[#F9FBFF] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] p-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="font-heading text-xs font-extrabold text-[#0B2353] truncate">
                          {brand.name}
                        </div>
                        <div className="text-[10px] text-slate-500 tabular-nums truncate">
                          {brand.productCount > 0 ? `${brand.productCount} item(s)` : 'Authorized'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 7. HOW IT WORKS — ORDER IN 4 SIMPLE STEPS (Matching Landing Page Section 6) */}
          <section id="how-it-works" className="bg-white py-14 sm:py-18 border-t border-[#EEF2F8]">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="text-center space-y-1.5">
                <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[var(--brand-primary)]">
                  — HOW IT WORKS —
                </div>
                <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353]">
                  Order in 4 Simple Steps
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
                    title: 'Browse Live Stock',
                    desc: 'Filter by category, brand, or toggle between Retail and Wholesale pack pricing.',
                  },
                  {
                    icon: ShoppingBag,
                    title: 'Add to Cart',
                    desc: 'Select product variants, adjust quantities, and review your order summary.',
                  },
                  {
                    icon: Rocket,
                    title: 'Confirm Checkout',
                    desc: `Choose Cash, ZAAD, eDahab, or Bank Transfer and confirm delivery in ${store.city}.`,
                  },
                  {
                    icon: TrendingUp,
                    title: 'Dispatch & Track',
                    desc: 'Receive an instant WEB reference number to track live confirmation anytime.',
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

          {/* 8. STORE HIGHLIGHTS CAROUSEL + BRANCHES & FAQ (Matching Landing Page Section 7) */}
          <section className="bg-[#F9FBFF] py-14 sm:py-18 border-t border-[#EEF2F8]">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
              <div className="space-y-8">
                <div className="text-center space-y-1.5">
                  <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[var(--brand-primary)]">
                    — BUYER PROMISES —
                  </div>
                  <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353]">
                    Why Customers Shop With {store.name}
                  </h2>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setHighlightPage(
                        (prev) => (prev - 1 + highlightPages.length) % highlightPages.length
                      )
                    }
                    aria-label="Previous store highlights"
                    className="hidden md:flex w-10 h-10 rounded-full border border-[#E2E8F0] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-5">
                    {activeHighlightCards.map((card, idx) => (
                      <motion.div
                        key={`${highlightPage}_${idx}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, delay: idx * 0.05, ease: EASE_OUT }}
                        className="rounded-2xl border border-[#EAEFF7] bg-white p-6 flex flex-col justify-between gap-4 shadow-[0_12px_28px_-22px_rgba(11,35,83,0.18)]"
                      >
                        <div className="flex items-start gap-3.5">
                          <span className="w-10 h-10 rounded-full bg-[#0B2353] text-white font-heading text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                            {card.code}
                          </span>
                          <p className="text-xs text-slate-600 leading-relaxed">{card.text}</p>
                        </div>
                        <div className="pt-2 border-t border-[#F4F6FA]">
                          <div className="font-heading text-xs font-extrabold text-[#0B2353]">
                            {card.title}
                          </div>
                          <div className="text-[11px] text-[var(--brand-primary)] font-semibold">
                            {card.role}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setHighlightPage((prev) => (prev + 1) % highlightPages.length)}
                    aria-label="Next store highlights"
                    className="hidden md:flex w-10 h-10 rounded-full border border-[#E2E8F0] bg-white hover:border-[var(--brand-primary)] text-[#0B2353] items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-2">
                  {highlightPages.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setHighlightPage(idx)}
                      aria-label={`Highlight slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === highlightPage
                          ? 'w-6 bg-[var(--brand-primary)]'
                          : 'w-2 bg-slate-300'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Branches & Buyer Guide FAQ Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pt-4 border-t border-[#EAEFF7]">
                <div className="lg:col-span-5 space-y-4">
                  <div className="font-heading text-lg font-extrabold text-[#0B2353]">
                    Verified Branch Locations ({branches.length || 1})
                  </div>
                  <div className="space-y-3">
                    {(branches.length > 0
                      ? branches
                      : [
                          {
                            id: 'main',
                            name: `${store.name} Main Branch`,
                            location: [store.address, store.city, store.country]
                              .filter(Boolean)
                              .join(', '),
                            phone: store.phone,
                            isMain: true,
                          },
                        ]
                    ).map((br) => (
                      <div
                        key={br.id}
                        className="rounded-2xl border border-[#EAEFF7] bg-white p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-heading text-sm font-extrabold text-[#0B2353]">
                            {br.name}
                          </div>
                          {br.isMain && (
                            <span className="text-[11px] font-bold text-[var(--brand-primary)]">
                              Main Branch
                            </span>
                          )}
                        </div>
                        {br.location && (
                          <div className="flex items-start gap-2 text-xs text-slate-600">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span>{br.location}</span>
                          </div>
                        )}
                        {br.phone && (
                          <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <a href={`tel:${br.phone}`} className="hover:underline">
                              {br.phone}
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 space-y-3">
                  <div className="font-heading text-lg font-extrabold text-[#0B2353]">
                    Frequently Asked Questions
                  </div>
                  {[
                    {
                      q: `How do I place a retail or wholesale order with ${store.name}?`,
                      a: `Add any item from the catalog above to your Cart, select Retail or Wholesale pricing where available, and confirm your delivery details in ${store.city}.`,
                    },
                    {
                      q: `Which payment methods are accepted?`,
                      a: `Orders are settled in ${currency} via ${availablePayments
                        .map((p) => p.label)
                        .join(', ')}.`,
                    },
                    {
                      q: 'Can I request a custom wholesale quotation?',
                      a: `Yes. Use Request Bulk Quote or message ${store.name} directly via WhatsApp for bulk carton pricing and scheduled deliveries.`,
                    },
                    {
                      q: 'How do I check the status of my order?',
                      a: 'Every online order issues a WEB-XXXXXX code. Click Track Order at the top of the page to check live confirmation anytime.',
                    },
                  ].map((item, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div
                        key={item.q}
                        className="rounded-2xl border border-[#EAEFF7] bg-white overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                          aria-expanded={isOpen}
                          className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-[#F9FBFF]"
                        >
                          <span className="font-heading text-xs sm:text-sm font-extrabold text-[#0B2353]">
                            {item.q}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-[var(--brand-primary)] shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div className="px-5 pb-4 text-xs text-slate-600 leading-relaxed border-t border-[#F4F6FA] pt-3">
                            {item.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* 9. SIGNATURE NAVY-TO-ORANGE GRADIENT CTA BANNER (Matching Landing Page Section 9) */}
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
                    Ready to Order from {store.name}?
                  </h2>
                  <p className="text-xs text-slate-200">
                    Shop live retail stock or request bulk wholesale carton rates across {store.city} today.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href="#catalog"
                  className="px-6 py-3 min-h-[44px] rounded-full bg-white hover:bg-slate-50 text-[#0B2353] text-xs font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors shadow-sm"
                >
                  <span>Shop All Products</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
                </a>
                <button
                  type="button"
                  onClick={() => setQuoteOpen(true)}
                  className="px-5 py-3 min-h-[44px] rounded-full border border-white/30 hover:bg-white/10 text-white text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                >
                  Bulk Quote
                </button>
              </div>
            </motion.div>
          </section>

          {/* 10. DIRECT STORE CONTACT & INQUIRY FORM (Matching Landing Page Section 10) */}
          <section id="contact" className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-16">
            <div className="rounded-3xl border border-[#EAEFF7] bg-white p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-5">
                <div className="space-y-2">
                  <div className="text-xs font-bold tracking-[0.12em] uppercase text-[var(--brand-primary)]">
                    CONTACT {store.name}
                  </div>
                  <h2 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2353] [text-wrap:balance]">
                    Need custom quantities or branch support?
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Message {store.name} directly for product availability, bulk carton quotations, or delivery coordination.
                  </p>
                </div>

                <div className="space-y-3 text-xs text-slate-600 pt-2">
                  {store.phone && (
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="w-9 h-9 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                        <Phone className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="font-bold text-[#0B2353]">Phone &amp; WhatsApp</div>
                        <a href={`tel:${store.phone}`} className="hover:underline">
                          {store.phone}
                        </a>
                      </div>
                    </div>
                  )}
                  {store.email && (
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                        <Mail className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="font-bold text-[#0B2353]">Email</div>
                        <div>{store.email}</div>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="font-bold text-[#0B2353]">Location</div>
                      <div>{[store.address, store.city, store.country].filter(Boolean).join(', ')}</div>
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
                    placeholder="Email or Phone *"
                    className="w-full h-11 px-4 rounded-xl border border-[#DCE3EE] bg-[#FCFDFF] text-xs text-[#0B2353] focus:outline-none focus:border-[var(--brand-primary)]"
                  />
                </div>

                <select
                  value={contactTopic}
                  onChange={(e) => setContactTopic(e.target.value)}
                  aria-label="Store Inquiry Topic"
                  className="w-full h-11 px-4 rounded-xl border border-[#DCE3EE] bg-[#FCFDFF] text-xs text-[#0B2353] focus:outline-none focus:border-[var(--brand-primary)]"
                >
                  <option value="Retail Product Order">Retail Product Order</option>
                  <option value="Wholesale & Bulk Supply">Wholesale &amp; Bulk Supply</option>
                  <option value="Delivery & Branch Pickup">Delivery &amp; Branch Pickup</option>
                  <option value="Services & Inquiries">Services &amp; Inquiries</option>
                </select>

                <textarea
                  required
                  rows={4}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder={`Write your message to ${store.name}...`}
                  className="w-full p-4 rounded-xl border border-[#DCE3EE] bg-[#FCFDFF] text-xs text-[#0B2353] focus:outline-none focus:border-[var(--brand-primary)] resize-none"
                />

                <button
                  type="submit"
                  disabled={submittingContact}
                  className="px-6 py-3 min-h-[44px] rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                >
                  <span>{submittingContact ? 'Sending...' : 'Send Message'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </section>
        </main>

        {/* 11. DEEP NAVY STOREFRONT FOOTER (Matching Landing Page Footer) */}
        <footer className="bg-[#0B2353] text-white">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-3 space-y-3">
              <div className="flex items-center gap-2.5">
                {store.logo && !brokenImages[`logo_${store.id}`] ? (
                  <img
                    src={store.logo}
                    alt={store.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 shrink-0"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-xl bg-[var(--brand-primary)] text-white font-heading text-base font-extrabold flex items-center justify-center shrink-0">
                    {store.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="font-heading text-base font-extrabold">{store.name}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed max-w-xs">
                {store.tagline || store.description}
              </p>
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-300 pt-1">
                <Globe className="w-3.5 h-3.5 text-[var(--brand-primary-light)]" />
                <span>
                  {store.city}, {store.country} · {currency}
                </span>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-2.5 text-xs">
              <div className="font-heading font-bold text-white text-xs">Quick Links</div>
              <div className="flex flex-col gap-2 text-slate-300">
                <a href="#top" className="hover:text-[var(--brand-primary-light)]">Home</a>
                <a href="#about-store" className="hover:text-[var(--brand-primary-light)]">About Store</a>
                <a href="#services" className="hover:text-[var(--brand-primary-light)]">Services</a>
                <a href="#wholesale-showcase" className="hover:text-[var(--brand-primary-light)]">Wholesale</a>
                <a href="#contact" className="hover:text-[var(--brand-primary-light)]">Contact</a>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-2.5 text-xs">
              <div className="font-heading font-bold text-white text-xs">Shopping</div>
              <div className="flex flex-col gap-2 text-slate-300">
                <a href="#catalog" className="hover:text-[var(--brand-primary-light)]">All Products</a>
                <button
                  type="button"
                  onClick={() => setTrackOpen(true)}
                  className="text-left hover:text-[var(--brand-primary-light)] cursor-pointer"
                >
                  Track Order
                </button>
                <button
                  type="button"
                  onClick={() => setQuoteOpen(true)}
                  className="text-left hover:text-[var(--brand-primary-light)] cursor-pointer"
                >
                  Bulk Quote
                </button>
                <button
                  type="button"
                  onClick={() => setBagOpen(true)}
                  className="text-left hover:text-[var(--brand-primary-light)] cursor-pointer"
                >
                  Cart ({bagCount})
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-2.5 text-xs">
              <div className="font-heading font-bold text-white text-xs">Platform</div>
              <div className="flex flex-col gap-2 text-slate-300">
                <Link to="/" className="hover:text-[var(--brand-primary-light)]">GanacsiPro Home</Link>
                <Link to="/register" className="hover:text-[var(--brand-primary-light)]">Register Store</Link>
                <Link to="/business/login" className="hover:text-[var(--brand-primary-light)]">Business Portal</Link>
                <Link to="/mobile" className="hover:text-[var(--brand-primary-light)]">Mobile POS</Link>
              </div>
            </div>

            <div className="lg:col-span-3 space-y-3 text-xs">
              <div className="font-heading font-bold text-white text-xs">Stay Connected</div>
              <p className="text-slate-300 leading-relaxed">
                Get restock alerts and exclusive deals directly from {store.name}.
              </p>
              <form onSubmit={handleSubscribe} className="flex items-center gap-1.5">
                <input
                  type="email"
                  required
                  value={subEmail}
                  onChange={(e) => setSubEmail(e.target.value)}
                  placeholder="Your email"
                  className="flex-1 min-w-0 h-10 px-3.5 rounded-lg border border-white/15 bg-white/10 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:border-[var(--brand-primary-light)]"
                />
                <button
                  type="submit"
                  disabled={submittingSub}
                  aria-label="Subscribe to store updates"
                  className="w-10 h-10 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>

          <div className="border-t border-white/10 bg-[#081B40]">
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-300">
              <div>
                © {new Date().getFullYear()} {store.name}. Verified Storefront.
              </div>
              <Link to="/" className="hover:text-[var(--brand-primary-light)] font-semibold">
                Powered by GanacsiPro
              </Link>
            </div>
          </div>
        </footer>

        {/* CONTIGUOUS PRODUCT DETAIL MODAL (PDP) */}
        {activeProduct && (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activeProduct.name}
            onClick={() => setActiveProduct(null)}
          >
            <div
              className="bg-white rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl border border-[#EAEFF7] grid grid-cols-1 md:grid-cols-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#F9FBFF] aspect-square md:aspect-auto md:min-h-[380px] relative">
                <img
                  src={pickProductImage(activeProduct, 0)}
                  alt={activeProduct.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs font-semibold text-[var(--brand-primary)]">
                      {[categoryMap.get(activeProduct.categoryId) || store.category, activeProduct.brand]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveProduct(null)}
                      aria-label="Close product details"
                      className="w-9 h-9 rounded-full border border-[#EAEFF7] flex items-center justify-center text-slate-500 hover:text-[#0B2353] cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <h3 className="font-heading text-xl sm:text-2xl font-extrabold text-[#0B2353]">
                    {activeProduct.name}
                  </h3>

                  {(() => {
                    const selectedVariant = activeProduct.variants.find(
                      (v) => v.id === pdpVariantId
                    );
                    const { finalPrice, basePrice, hasDiscount } = getEffectiveUnitPrice(
                      activeProduct,
                      pdpSaleMode,
                      selectedVariant
                    );
                    return (
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-heading text-2xl font-extrabold text-[#0B2353] tabular-nums">
                          {formatMoney(finalPrice, currency)}
                        </span>
                        {hasDiscount && (
                          <span className="text-sm text-slate-400 line-through tabular-nums">
                            {formatMoney(basePrice, currency)}
                          </span>
                        )}
                        <span className="text-xs text-slate-500">
                          /{' '}
                          {pdpSaleMode === 'wholesale'
                            ? activeProduct.wholesaleUnit || activeProduct.unit
                            : activeProduct.unit}
                        </span>
                      </div>
                    );
                  })()}

                  <p className="text-sm text-slate-600 leading-relaxed">
                    {activeProduct.description ||
                      `Genuine ${activeProduct.name} stocked by ${store.name}. SKU: ${activeProduct.sku || activeProduct.id}.`}
                  </p>

                  {activeProduct.sellingType === 'both' && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700">Order Mode</div>
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                        <button
                          type="button"
                          onClick={() => setPdpSaleMode('retail')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                            pdpSaleMode === 'retail'
                              ? 'bg-white text-[#0B2353] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Retail ({activeProduct.unit})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPdpSaleMode('wholesale')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                            pdpSaleMode === 'wholesale'
                              ? 'bg-white text-[#0B2353] shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Wholesale ({activeProduct.wholesaleUnit || 'pack'})
                        </button>
                      </div>
                    </div>
                  )}

                  {activeProduct.variants.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-700">Select Option</div>
                      <div className="flex flex-wrap gap-2">
                        {activeProduct.variants.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setPdpVariantId(v.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              pdpVariantId === v.id
                                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                                : 'border-[#EAEFF7] bg-white text-slate-700'
                            }`}
                          >
                            {v.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[#F0F3F8] flex items-center gap-3">
                  <div className="inline-flex items-center border border-[#EAEFF7] rounded-full h-11 px-1">
                    <button
                      type="button"
                      onClick={() => setPdpQty((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold tabular-nums">{pdpQty}</span>
                    <button
                      type="button"
                      onClick={() => setPdpQty((q) => q + 1)}
                      aria-label="Increase quantity"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={activeProduct.trackInventory && activeProduct.stock <= 0}
                    onClick={() => {
                      const variant = activeProduct.variants.find((v) => v.id === pdpVariantId);
                      addToBag(activeProduct, pdpQty, pdpSaleMode, variant);
                      setActiveProduct(null);
                      setBagOpen(true);
                    }}
                    className="flex-1 h-11 px-5 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                  >
                    Add to Cart
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* BULK QUOTE MODAL */}
        {quoteOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Request Bulk Quote"
            onClick={() => setQuoteOpen(false)}
          >
            <div
              className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-[#EAEFF7] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[var(--brand-primary)]" />
                  <h3 className="font-heading text-base font-extrabold text-[#0B2353]">
                    Request Wholesale / Service Quote
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setQuoteOpen(false)}
                  aria-label="Close quote form"
                  className="w-8 h-8 rounded-full border border-[#EAEFF7] flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitQuote} className="space-y-3">
                <input
                  type="text"
                  required
                  value={quoteName}
                  onChange={(e) => setQuoteName(e.target.value)}
                  placeholder="Your Full Name or Business *"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#DCE3EE] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
                />
                <input
                  type="tel"
                  required
                  value={quotePhone}
                  onChange={(e) => setQuotePhone(e.target.value)}
                  placeholder="Phone / WhatsApp Number *"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#DCE3EE] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
                />
                <textarea
                  required
                  rows={4}
                  value={quoteDetails}
                  onChange={(e) => setQuoteDetails(e.target.value)}
                  placeholder="List the products, carton quantities, or services you need..."
                  className="w-full p-3.5 rounded-xl border border-[#DCE3EE] text-xs focus:outline-none focus:border-[var(--brand-primary)] resize-none"
                />
                <button
                  type="submit"
                  disabled={submittingQuote}
                  className="w-full h-11 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold cursor-pointer"
                >
                  {submittingQuote ? 'Sending...' : 'Send Request to Store'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TRACK ORDER MODAL */}
        {trackOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Track Order"
            onClick={() => setTrackOpen(false)}
          >
            <div
              className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-[#EAEFF7] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PackageCheck className="w-5 h-5 text-[var(--brand-primary)]" />
                  <h3 className="font-heading text-base font-extrabold text-[#0B2353]">
                    Track Your Order
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setTrackOpen(false)}
                  aria-label="Close order tracker"
                  className="w-8 h-8 rounded-full border border-[#EAEFF7] flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleTrackOrder} className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={trackNumber}
                  onChange={(e) => setTrackNumber(e.target.value)}
                  placeholder="Order number (e.g. WEB-123456)"
                  className="flex-1 h-10 px-3.5 rounded-xl border border-[#DCE3EE] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
                />
                <button
                  type="submit"
                  disabled={trackingLoading}
                  className="h-10 px-4 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {trackingLoading ? '...' : 'Check'}
                </button>
              </form>

              {trackError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                  {trackError}
                </div>
              )}

              {trackedOrder && (
                <div className="rounded-2xl bg-[var(--brand-primary-soft)] border border-[#F5DDD0] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-bold text-[#0B2353]">
                    <span>Order #{trackedOrder.orderNumber}</span>
                    <span className="capitalize text-[var(--brand-primary)]">
                      {trackedOrder.orderStatus}
                    </span>
                  </div>
                  <div className="text-slate-600 flex items-center justify-between">
                    <span>
                      {trackedOrder.itemsCount} item(s) · {trackedOrder.date}
                    </span>
                    <span className="font-extrabold text-[#0B2353] tabular-nums">
                      {formatMoney(trackedOrder.total, trackedOrder.currency)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SLIDE-OVER SHOPPING CART & CHECKOUT DRAWER */}
        {bagOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="Shopping Cart"
            onClick={() => setBagOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white h-full flex flex-col justify-between shadow-2xl border-l border-[#EAEFF7]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-5 border-b border-[#EAEFF7] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <ShoppingCart className="w-5 h-5 text-[var(--brand-primary)]" />
                  <h2 className="font-heading text-base font-extrabold text-[#0B2353]">
                    Shopping Cart ({bagCount})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBagOpen(false)}
                  aria-label="Close cart"
                  className="w-9 h-9 rounded-full border border-[#EAEFF7] flex items-center justify-center text-slate-500 hover:text-[#0B2353] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {confirmedOrder ? (
                  <div className="rounded-2xl border border-[#F5DDD0] bg-[var(--brand-primary-soft)] p-6 space-y-3 text-center">
                    <CheckCircle2 className="w-10 h-10 text-[var(--brand-primary)] mx-auto" />
                    <div className="font-heading text-lg font-extrabold text-[#0B2353]">
                      Order #{confirmedOrder.orderNumber} Confirmed
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Your order for{' '}
                      <span className="font-bold tabular-nums">
                        {formatMoney(confirmedOrder.total, confirmedOrder.currency)}
                      </span>{' '}
                      has been sent directly to {confirmedOrder.businessName}. Use Track Order anytime with your reference number.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmedOrder(null);
                        setBagOpen(false);
                      }}
                      className="mt-2 px-5 py-2.5 min-h-[40px] rounded-full bg-[var(--brand-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Continue Shopping
                    </button>
                  </div>
                ) : bag.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
                    <div className="font-heading text-base font-bold text-[#0B2353]">
                      Your cart is empty
                    </div>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto">
                      Add retail or wholesale items from {store.name} to place an order with fast local delivery.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      {bag.map((item) => (
                        <div
                          key={item.key}
                          className="rounded-2xl border border-[#EAEFF7] p-3.5 flex items-center gap-3.5"
                        >
                          <img
                            src={pickProductImage(item.product, 0)}
                            alt={item.product.name}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-xl object-cover bg-[#F9FBFF] shrink-0"
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="text-xs font-bold text-[#0B2353] truncate">
                              {item.product.name}
                              {item.variant ? ` · ${item.variant.name}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {formatMoney(item.unitPrice, currency)} / {item.unitLabel} (
                              {item.saleMode})
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => updateBagQty(item.key, -1)}
                                aria-label="Decrease quantity"
                                className="w-7 h-7 rounded-full border border-[#EAEFF7] flex items-center justify-center text-slate-600 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-bold tabular-nums w-6 text-center">
                                {item.qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateBagQty(item.key, 1)}
                                aria-label="Increase quantity"
                                className="w-7 h-7 rounded-full border border-[#EAEFF7] flex items-center justify-center text-slate-600 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <div className="text-right space-y-2 shrink-0">
                            <div className="text-xs font-extrabold text-[#0B2353] tabular-nums">
                              {formatMoney(item.unitPrice * item.qty, currency)}
                            </div>
                            <button
                              type="button"
                              onClick={() => removeBagItem(item.key)}
                              aria-label="Remove item"
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <form
                      id="store-checkout-form"
                      onSubmit={handlePlaceOrder}
                      className="space-y-3.5 pt-3 border-t border-[#EAEFF7]"
                    >
                      <div className="font-heading text-xs font-bold uppercase tracking-wider text-[var(--brand-primary)]">
                        Delivery &amp; Payment Details
                      </div>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Full Name *"
                        className="w-full h-10 px-3.5 rounded-xl border border-[#DCE3EE] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
                      />
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Phone / WhatsApp Number *"
                        className="w-full h-10 px-3.5 rounded-xl border border-[#DCE3EE] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
                      />
                      <input
                        type="text"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder={`Delivery Address (${store.city})`}
                        className="w-full h-10 px-3.5 rounded-xl border border-[#DCE3EE] text-xs focus:outline-none focus:border-[var(--brand-primary)]"
                      />
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-600">
                          Payment Method
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(
                              e.target.value as 'cash' | 'zaad' | 'edahab' | 'bank'
                            )
                          }
                          className="w-full h-10 px-3 rounded-xl border border-[#DCE3EE] text-xs bg-white focus:outline-none focus:border-[var(--brand-primary)]"
                        >
                          {availablePayments.map((pm) => (
                            <option key={pm.id} value={pm.id}>
                              {pm.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="Optional delivery notes..."
                        className="w-full p-3 rounded-xl border border-[#DCE3EE] text-xs focus:outline-none focus:border-[var(--brand-primary)] resize-none"
                      />
                    </form>
                  </>
                )}
              </div>

              {bag.length > 0 && !confirmedOrder && (
                <div className="p-6 border-t border-[#EAEFF7] bg-[#F9FBFF] space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-600">Subtotal</span>
                    <span className="font-heading text-lg font-extrabold text-[#0B2353] tabular-nums">
                      {formatMoney(bagSubtotal, currency)}
                    </span>
                  </div>
                  <button
                    type="submit"
                    form="store-checkout-form"
                    disabled={submittingOrder}
                    className="w-full h-12 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {submittingOrder
                      ? 'Placing Order...'
                      : `Confirm Order · ${formatMoney(bagSubtotal, currency)}`}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
