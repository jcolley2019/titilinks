import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Crown, Loader2, Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { signupPathFor } from '@/lib/seo-marketing-html';
import { useLanguage } from '@/hooks/useLanguage';
import { useAuth } from '@/hooks/useAuth';
import { useAlreadySubscribedHandler } from '@/hooks/useAlreadySubscribed';
import { startCheckout, stashPendingCheckout } from '@/lib/billing';
import {
  PRO_PRICE,
  intervalToggleLabels,
  proAnchorLabel,
  proDesc,
  proFeatures,
  proFoundingLabel,
  proPeriodLabel,
} from '@/lib/pricing';
import { toast } from '@/hooks/use-toast';
import { PhoneFrame } from './PhoneFrame';

const BG = 'hsl(30 15% 6%)';
const SURFACE = 'hsl(30 12% 10%)';
const HAIRLINE = 'hsl(30 10% 16%)';
const GOLD = '#C9A55C';

// PRICE.TRUTH.1 TASK 3: static, decorative phone-screen mocks flanking the
// pricing grid at desktop widths — reinforces the free → Pro upgrade story
// (plain link stack vs. a branded, animated page) without wiring any live
// app state. Judgment call on placement/content — flagged for visual review.
function FreeScreenMock() {
  const { t } = useLanguage();
  return (
    <div className="flex h-full flex-col items-center px-5 pt-16 pb-6" style={{ backgroundColor: BG }}>
      <div className="h-16 w-16 rounded-full bg-white/10" />
      <div className="mt-3 h-3 w-24 rounded-full bg-white/20" />
      <div className="mt-2 h-2 w-32 rounded-full bg-white/10" />
      <div className="mt-8 flex w-full flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-11 w-full rounded-xl border border-white/10 bg-white/5" />
        ))}
      </div>
      <div className="mt-auto pt-6 text-[9px] text-white/30">{t('publicFooter.madeWith')} TitiLinks</div>
    </div>
  );
}

function ProScreenMock() {
  return (
    <div
      className="flex h-full flex-col items-center px-5 pt-16 pb-6"
      style={{ background: `linear-gradient(180deg, ${SURFACE}, ${BG})` }}
    >
      <div className="h-16 w-16 rounded-full ring-2" style={{ backgroundColor: `${GOLD}33`, boxShadow: `0 0 24px -4px ${GOLD}88` }} />
      <div className="mt-3 h-3 w-28 rounded-full" style={{ backgroundColor: `${GOLD}55` }} />
      <div className="mt-2 h-2 w-20 rounded-full bg-white/15" />
      <div className="mt-8 flex w-full flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-11 w-full rounded-xl"
            style={{
              background: i === 0 ? GOLD : 'rgba(255,255,255,0.06)',
              border: i === 0 ? 'none' : `1px solid ${GOLD}40`,
              boxShadow: i === 0 ? `0 0 20px -4px ${GOLD}aa` : 'none',
            }}
          />
        ))}
      </div>
      <div className="mt-auto flex items-center gap-1 pt-6 text-[9px] font-semibold" style={{ color: GOLD }}>
        <Sparkles className="h-2.5 w-2.5" /> PRO
      </div>
    </div>
  );
}

export function PricingSection() {
  const { language } = useLanguage();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const { user } = useAuth();
  const handleAlreadySubscribed = useAlreadySubscribedHandler();
  const tx = (en: string, es: string) => (language === 'es' ? es : en);
  // TASK 3: annual is the default — surfaces the founding $7/mo price first.
  const [isAnnual, setIsAnnual] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  // BILL.B1 — the Pro CTA does one of two things depending on auth state:
  //   signed out → stash which interval they picked, then send them to signup;
  //                Editor resumes the checkout once the session exists.
  //   signed in  → straight to a Stripe Checkout session for that interval.
  const interval = isAnnual ? 'year' : 'month';

  // UPGRADE.1 — price, anchor, features and toggle copy come from
  // src/lib/pricing.ts, shared verbatim with /dashboard/upgrade.
  const period = proPeriodLabel(language, interval);
  const toggle = intervalToggleLabels(language);

  const handleUpgrade = async () => {
    setCheckoutLoading(true);
    const { error, status } = await startCheckout(interval);
    // On success `startCheckout` has already navigated to Stripe; only the
    // failure path ever runs the lines below.
    if (error) {
      setCheckoutLoading(false);
      // FRAGILE.SUB.1 — 409 = already subscribed; never a second checkout.
      if (handleAlreadySubscribed(status)) return;
      console.error('[billing] checkout failed:', error);
      toast({
        title: tx('Could not start checkout', 'No se pudo iniciar el pago'),
        variant: 'destructive',
      });
    }
  };

  const plans = [
    {
      id: 'free',
      name: tx('Free', 'Gratis'),
      price: 'US$0',
      periodLabel: tx('/forever', ' para siempre'),
      desc: tx('Everything you need to launch your first page.', 'Todo para lanzar tu primera página.'),
      features: [
        tx('Unlimited links', 'Enlaces ilimitados'),
        tx('1 page', '1 página'),
        tx('Basic analytics', 'Estadísticas básicas'),
        tx('WhatsApp link builder', 'Creador de enlaces de WhatsApp'),
        tx('Basic themes', 'Temas básicos'),
        tx('Mobile-optimized', 'Optimizado para móvil'),
        tx('TitiLinks branding', 'Marca TitiLinks'),
      ],
      cta: tx('Get started free', 'Empezar gratis'),
      popular: false,
      comingSoon: false,
      founding: false,
    },
    {
      id: 'pro',
      name: 'Pro',
      price: PRO_PRICE[interval],
      anchorPrice: proAnchorLabel(language),
      periodLabel: period,
      desc: proDesc(language),
      features: proFeatures(language),
      cta: tx('Get started', 'Empezar'),
      popular: true,
      comingSoon: false,
      founding: true,
    },
    {
      id: 'business',
      name: tx('Business', 'Negocio'),
      price: null,
      periodLabel: '',
      desc: tx('For teams and agencies managing creators.', 'Para equipos y agencias con varios creadores.'),
      features: [
        tx('Everything in Pro', 'Todo lo de Pro'),
        tx('Team collaboration', 'Colaboración en equipo'),
        tx('White-label', 'Marca blanca'),
        tx('API access', 'Acceso a la API'),
        tx('Priority support', 'Soporte prioritario'),
      ],
      cta: tx('Coming soon', 'Próximamente'),
      popular: false,
      comingSoon: true,
      founding: false,
    },
  ];

  const differentiators = [
    tx('0% transaction fees — forever', '0% de comisión, para siempre'),
    tx('English + Español, nativo', 'Inglés y español, nativo'),
    tx('WhatsApp-first for creators', 'Pensado en WhatsApp para creadores'),
  ];

  const reveal = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 20 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, margin: '-60px' },
          transition: { duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <section id="pricing" className="relative px-5 py-24 sm:py-32" style={{ backgroundColor: BG }}>
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <motion.div {...reveal(0)} className="mx-auto max-w-2xl text-center">
          <div className="mb-5 flex items-center justify-center gap-3">
            <span className="h-px w-7" style={{ backgroundColor: GOLD }} />
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: GOLD }}>
              {tx('Pricing', 'Precios')}
            </p>
            <span className="h-px w-7" style={{ backgroundColor: GOLD }} />
          </div>
          <h2 className="font-display text-4xl font-semibold leading-[1.05] text-white sm:text-5xl">
            {tx('Start free, ', 'Empieza gratis, ')}
            <span style={{ color: GOLD }}>{tx('upgrade when you’re ready', 'mejora cuando quieras')}</span>.
          </h2>
          <p className="mx-auto mt-5 max-w-md text-base text-white/55 sm:text-lg">
            {tx('No hidden fees. Cancel anytime.', 'Sin cargos ocultos. Cancela cuando quieras.')}
          </p>

          {/* Billing toggle */}
          <div className="mt-8 flex items-center justify-center gap-4">
            <span className={`text-sm font-medium ${!isAnnual ? 'text-white' : 'text-white/45'}`}>{toggle.monthly}</span>
            <button
              onClick={() => setIsAnnual((v) => !v)}
              aria-label={toggle.aria}
              className="relative h-7 w-14 rounded-full transition-colors"
              style={{ backgroundColor: isAnnual ? GOLD : 'hsl(30 12% 20%)' }}
            >
              <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform ${isAnnual ? 'translate-x-7' : ''}`} />
            </button>
            <span className={`text-sm font-medium ${isAnnual ? 'text-white' : 'text-white/45'}`}>{toggle.annual}</span>
            {isAnnual && (
              <span className="ml-1 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ backgroundColor: `${GOLD}22`, color: GOLD }}>
                {toggle.save}
              </span>
            )}
          </div>
        </motion.div>

        {/* Plans, flanked by phone mocks at desktop widths */}
        <div className="mt-14 grid items-center gap-6 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)_minmax(0,220px)]">
          <motion.div {...reveal(0.05)} className="hidden justify-self-center lg:block">
            <PhoneFrame displayWidth={200}>
              <FreeScreenMock />
            </PhoneFrame>
          </motion.div>

          <div className="grid items-stretch gap-5 md:grid-cols-3">
            {plans.map((plan, i) => (
              <motion.div
                key={plan.id}
                data-testid={`pricing-card-${plan.id}`}
                {...reveal(0.08 * (i + 1))}
                className="relative flex flex-col rounded-3xl p-6 sm:p-7"
                style={{
                  backgroundColor: SURFACE,
                  border: plan.popular ? `1px solid ${GOLD}80` : `1px solid ${HAIRLINE}`,
                  boxShadow: plan.popular ? `0 0 50px -16px ${GOLD}66` : 'none',
                  opacity: plan.comingSoon ? 0.72 : 1,
                }}
              >
                {plan.popular && (
                  <span className="absolute -top-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full px-3 py-1 text-xs font-bold" style={{ backgroundColor: GOLD, color: BG }}>
                    <Crown className="h-3.5 w-3.5" /> {tx('Most popular', 'Más popular')}
                  </span>
                )}
                {plan.comingSoon && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-xs font-semibold text-white/70" style={{ backgroundColor: 'hsl(30 10% 22%)' }}>
                    {tx('Coming soon', 'Próximamente')}
                  </span>
                )}

                <div className="flex-1">
                  <h3 className="font-display text-2xl font-semibold text-white">{plan.name}</h3>

                  {plan.price === null ? (
                    <p className="mt-3 text-sm text-white/55">{plan.desc}</p>
                  ) : (
                    <>
                      <div className="mt-3 flex items-baseline gap-1">
                        <span className="text-4xl font-bold text-white">{plan.price}</span>
                        <span className="text-sm text-white/45">{plan.periodLabel}</span>
                      </div>
                      {plan.founding && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-white/35 line-through">{plan.anchorPrice}</span>
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                            style={{ backgroundColor: `${GOLD}22`, color: GOLD }}
                          >
                            {proFoundingLabel(language)}
                          </span>
                        </div>
                      )}
                      <p className="mt-3 text-sm text-white/55">{plan.desc}</p>
                    </>
                  )}

                  <ul className="mt-6 flex flex-col gap-3">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2.5">
                        <span className="grid h-5 w-5 flex-shrink-0 place-items-center rounded-full" style={{ backgroundColor: `${GOLD}22` }}>
                          <Check className="h-3 w-3" style={{ color: GOLD }} />
                        </span>
                        <span className="text-sm text-white/80">{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  {plan.comingSoon ? (
                    <button
                      disabled
                      data-testid={`pricing-cta-${plan.id}`}
                      className="w-full cursor-default rounded-full py-2.5 text-sm font-semibold text-white/45"
                      style={{ border: `1px solid ${HAIRLINE}` }}
                    >
                      {plan.cta}
                    </button>
                  ) : plan.id === 'pro' && user ? (
                    <button
                      type="button"
                      onClick={handleUpgrade}
                      disabled={checkoutLoading}
                      data-testid="pricing-cta-pro"
                      data-billing-interval={interval}
                      className="flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-center text-sm font-semibold transition-transform duration-150 hover:-translate-y-px active:scale-[0.99] disabled:cursor-wait disabled:opacity-70"
                      style={{ backgroundColor: GOLD, color: BG }}
                    >
                      {checkoutLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                      {checkoutLoading ? tx('Redirecting…', 'Redirigiendo…') : tx('Upgrade to Pro', 'Mejorar a Pro')}
                    </button>
                  ) : (
                    <Link
                      to={signupPathFor(pathname)}
                      onClick={plan.id === 'pro' ? () => stashPendingCheckout(interval) : undefined}
                      data-testid={`pricing-cta-${plan.id}`}
                      data-billing-interval={plan.id === 'pro' ? interval : undefined}
                      className="block w-full rounded-full py-2.5 text-center text-sm font-semibold transition-transform duration-150 hover:-translate-y-px active:scale-[0.99]"
                      style={
                        plan.popular
                          ? { backgroundColor: GOLD, color: BG }
                          : { border: `1px solid ${GOLD}`, color: GOLD }
                      }
                    >
                      {plan.cta}
                    </Link>
                  )}
                </div>
              </motion.div>
            ))}
          </div>

          <motion.div {...reveal(0.05)} className="hidden justify-self-center lg:block">
            <PhoneFrame displayWidth={200}>
              <ProScreenMock />
            </PhoneFrame>
          </motion.div>
        </div>

        {/* Differentiator strip */}
        <motion.div
          {...reveal(0.3)}
          className="mx-auto mt-14 flex max-w-3xl flex-wrap items-center justify-center gap-x-8 gap-y-3 text-center"
        >
          {differentiators.map((d) => (
            <span key={d} className="flex items-center gap-2 text-sm font-medium text-white/60">
              <span className="h-1 w-1 rounded-full" style={{ backgroundColor: GOLD }} />
              {d}
            </span>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
