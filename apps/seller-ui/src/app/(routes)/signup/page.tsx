'use client';

import Link from 'next/link';
import { PasswordInput } from '../../components/PasswordInput';
import {
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { SellerHeader } from '../../components/SellerHeader';
import {
  createSellerShop,
  createStripeConnectLink,
  getCurrentSeller,
  getSellerApiErrorMessage,
  logoutSeller,
  registerSeller,
  SafeSeller,
  SellerShop,
  verifySeller,
} from '../../lib/sellerApi';
import {
  SellerRegistrationValues,
  SellerShopValues,
  validateSellerRegistration,
  validateSellerShop,
} from '../../lib/sellerFormValidation';

const shopCategories = [
  ['clothing', 'Clothing & Apparel'],
  ['electronics', 'Electronics & Gadgets'],
  ['grocery', 'Grocery & Supermarkets'],
  ['restaurant', 'Restaurants & Cafes'],
  ['beauty', 'Beauty & Personal Care'],
  ['furniture', 'Furniture & Home Decor'],
  ['books', 'Books & Stationery'],
  ['toys', 'Toys & Games'],
  ['sports', 'Sports & Fitness'],
  ['hardware', 'Hardware & Tools'],
  ['pet', 'Pet Supplies & Services'],
  ['medical', 'Medical Supplies & Equipment'],
  ['jewelry', 'Jewelry & Accessories'],
  ['florist', 'Florist & Gifts'],
  ['baby', 'Baby Products & Kids Stores'],
  ['art', 'Art & Collectibles'],
  ['music', 'Music & Entertainment'],
  ['technology', 'Technology & Electronics'],
  ['garden', 'Garden & Outdoor Living'],
  ['bakery', 'Bakery & Pastry'],
  ['optical', 'Optical & Vision Care'],
  ['mobile', 'Mobile Phones & Accessories'],
  ['real_estate', 'Real Estate & Home Services'],
  ['fitness', 'Fitness & Sports'],
  ['entertainment', 'Entertainment & Media'],
  ['automotive', 'Automotive & Motor Vehicles'],
  ['outdoors', 'Outdoors & Camping'],
  ['home', 'Home & Living'],
  ['health', 'Health & Wellness'],
  ['other', 'Other'],
] as const;

const countries = [
  ['AU', 'Australia', '+61', '🇦🇺'],
  ['AT', 'Austria', '+43', '🇦🇹'],
  ['BE', 'Belgium', '+32', '🇧🇪'],
  ['BR', 'Brazil', '+55', '🇧🇷'],
  ['BG', 'Bulgaria', '+359', '🇧🇬'],
  ['CA', 'Canada', '+1', '🇨🇦'],
  ['HR', 'Croatia', '+385', '🇭🇷'],
  ['CY', 'Cyprus', '+357', '🇨🇾'],
  ['CZ', 'Czech Republic', '+420', '🇨🇿'],
  ['DK', 'Denmark', '+45', '🇩🇰'],
  ['EE', 'Estonia', '+372', '🇪🇪'],
  ['FI', 'Finland', '+358', '🇫🇮'],
  ['FR', 'France', '+33', '🇫🇷'],
  ['DE', 'Germany', '+49', '🇩🇪'],
  ['GI', 'Gibraltar', '+350', '🇬🇮'],
  ['GR', 'Greece', '+30', '🇬🇷'],
  ['HK', 'Hong Kong', '+852', '🇭🇰'],
  ['HU', 'Hungary', '+36', '🇭🇺'],
  ['IN', 'India', '+91', '🇮🇳'],
  ['ID', 'Indonesia', '+62', '🇮🇩'],
  ['IE', 'Ireland', '+353', '🇮🇪'],
  ['IT', 'Italy', '+39', '🇮🇹'],
  ['JP', 'Japan', '+81', '🇯🇵'],
  ['LV', 'Latvia', '+371', '🇱🇻'],
  ['LI', 'Liechtenstein', '+423', '🇱🇮'],
  ['LT', 'Lithuania', '+370', '🇱🇹'],
  ['LU', 'Luxembourg', '+352', '🇱🇺'],
  ['MY', 'Malaysia', '+60', '🇲🇾'],
  ['MT', 'Malta', '+356', '🇲🇹'],
  ['MX', 'Mexico', '+52', '🇲🇽'],
  ['NL', 'Netherlands', '+31', '🇳🇱'],
  ['NZ', 'New Zealand', '+64', '🇳🇿'],
  ['NO', 'Norway', '+47', '🇳🇴'],
  ['PL', 'Poland', '+48', '🇵🇱'],
  ['PT', 'Portugal', '+351', '🇵🇹'],
  ['RO', 'Romania', '+40', '🇷🇴'],
  ['SG', 'Singapore', '+65', '🇸🇬'],
  ['SK', 'Slovakia', '+421', '🇸🇰'],
  ['SI', 'Slovenia', '+386', '🇸🇮'],
  ['ES', 'Spain', '+34', '🇪🇸'],
  ['SE', 'Sweden', '+46', '🇸🇪'],
  ['CH', 'Switzerland', '+41', '🇨🇭'],
  ['TH', 'Thailand', '+66', '🇹🇭'],
  ['AE', 'United Arab Emirates', '+971', '🇦🇪'],
  ['GB', 'United Kingdom', '+44', '🇬🇧'],
  ['US', 'United States', '+1', '🇺🇸'],
] as const;

const emptyRegistration: SellerRegistrationValues = {
  name: '',
  email: '',
  password: '',
  phone_number: '',
  country: 'IN',
};

const emptyShop: SellerShopValues = {
  name: '',
  bio: '',
  address: '',
  opening_hours: '',
  website: '',
  category: '',
};

type SignupStep = 'account' | 'verification' | 'shop' | 'connect';

export default function SellerRegisterPage() {
  const [step, setStep] = useState<SignupStep>('account');
  const [registration, setRegistration] =
    useState<SellerRegistrationValues>(emptyRegistration);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('IN');
  const [isPhoneCountryOpen, setIsPhoneCountryOpen] = useState(false);
  const [phoneCountrySearch, setPhoneCountrySearch] = useState('');
  const [isCountryOpen, setIsCountryOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [otp, setOtp] = useState('');
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [shopValues, setShopValues] = useState<SellerShopValues>(emptyShop);
  const [seller, setSeller] = useState<SafeSeller | null>(null);
  const [createdShop, setCreatedShop] = useState<SellerShop | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getCurrentSeller()
      .then((profile) => {
        if (!active) {
          return;
        }
        setSeller(profile);
        if (profile.shop) {
          setCreatedShop(profile.shop);
          setStep('connect');
        } else {
          setStep('shop');
        }
      })
      .catch((requestError: unknown) => {
        if (
          active &&
          !(
            requestError &&
            typeof requestError === 'object' &&
            'response' in requestError &&
            requestError.response &&
            typeof requestError.response === 'object' &&
            'status' in requestError.response &&
            requestError.response.status === 401
          )
        ) {
          setError(getSellerApiErrorMessage(requestError));
        }
      })
      .finally(() => {
        if (active) {
          setIsCheckingSession(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const clearSession = () => {
      setSeller(null);
      setCreatedShop(null);
      setStep('account');
    };
    window.addEventListener('seller:session-cleared', clearSession);
    return () =>
      window.removeEventListener('seller:session-cleared', clearSession);
  }, []);

  const updateRegistration = (
    field: keyof SellerRegistrationValues,
    value: string
  ) => {
    setRegistration((current) => ({ ...current, [field]: value }));
  };

  const updateShop = (field: keyof SellerShopValues, value: string) => {
    setShopValues((current) => ({ ...current, [field]: value }));
  };

  const selectedPhoneCountry =
    countries.find(([code]) => code === phoneCountryCode) ?? countries[0];
  const selectedCountry =
    countries.find(([code]) => code === registration.country) ??
    countries.find(([code]) => code === 'IN') ??
    countries[0];
  const filteredPhoneCountries = countries.filter(([, label, dialCode]) =>
    `${label} ${dialCode}`
      .toLowerCase()
      .includes(phoneCountrySearch.trim().toLowerCase())
  );
  const filteredCountries = countries.filter(([, label]) =>
    label.toLowerCase().includes(countrySearch.trim().toLowerCase())
  );

  const submitAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const phoneDialCode =
      countries.find(([code]) => code === phoneCountryCode)?.[2] ?? '+1';
    const normalizedPhone = `${phoneDialCode}${phoneNumber.replace(/\D/g, '')}`;
    const registrationForValidation = {
      ...registration,
      phone_number: normalizedPhone,
    };
    const validationError = validateSellerRegistration(registrationForValidation);
    if (validationError) {
      setError(validationError);
      return;
    }

    const normalized = {
      ...registration,
      name: registration.name.trim(),
      email: registration.email.trim().toLowerCase(),
      phone_number: normalizedPhone,
      country: registration.country.trim(),
    };
    setRegistration(normalized);
    setIsSubmitting(true);
    try {
      await registerSeller(normalized);
      setStep('verification');
    } catch (requestError) {
      setError(getSellerApiErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otp)) {
      setError('Enter the six-digit verification code sent to your email.');
      return;
    }

    setIsSubmitting(true);
    try {
      const verifiedSeller = await verifySeller(registration, otp);
      setSeller(verifiedSeller);
      setRegistration((current) => ({ ...current, password: '' }));
      setOtp('');
      setStep('shop');
    } catch (requestError) {
      setError(getSellerApiErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateOtpDigit = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    setOtp((current) => {
      const digits = current.padEnd(6, ' ').split('');
      digits[index] = digit || ' ';
      return digits.join('').slice(0, 6);
    });
    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === 'Backspace' && !otp[index]?.trim() && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    setOtp(pasted);
    otpInputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const submitShop = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const validationError = validateSellerShop(shopValues);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!seller) {
      setError('Sign in as a seller to create your shop.');
      return;
    }

    setIsSubmitting(true);
    try {
      const shop = await createSellerShop({
        ...shopValues,
        name: shopValues.name.trim(),
        bio: shopValues.bio.trim(),
        address: shopValues.address.trim(),
        opening_hours: shopValues.opening_hours.trim(),
        website: shopValues.website.trim() || undefined,
      });
      setCreatedShop(shop);
      setSeller((current) => (current ? { ...current, shop } : current));
          setStep('connect');
    } catch (requestError) {
      setError(getSellerApiErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const signOut = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await logoutSeller();
      setSeller(null);
      setCreatedShop(null);
      setRegistration(emptyRegistration);
      setPhoneNumber('');
      setPhoneCountryCode('IN');
      setPhoneCountrySearch('');
      setIsPhoneCountryOpen(false);
      setCountrySearch('');
      setIsCountryOpen(false);
      setShopValues(emptyShop);
      setStep('account');
    } catch (requestError) {
      setError(getSellerApiErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="store-shell">
      <SellerHeader />

      <section
        className="auth-panel seller-onboarding"
        aria-labelledby="seller-register-title"
      >
        <p className="catalog-eyebrow">SELL WITH ESHOP</p>
        <h1 id="seller-register-title">Seller onboarding</h1>
        <div className="seller-stepper" aria-label="Seller setup progress">
          <span
            className={
              step === 'account' || step === 'verification' ? 'is-active' : ''
            }
          >
            Create account
          </span>
          <span className={step === 'shop' ? 'is-active' : ''}>
            Set up shop
          </span>
          <span className={step === 'connect' ? 'is-active' : ''}>
            Connect bank
          </span>
        </div>

        {isCheckingSession ? (
          <p className="auth-notice" role="status">
            Checking seller session…
          </p>
        ) : (
          <>
            {error && (
              <p className="auth-error seller-form-error" role="alert">
                {error}
              </p>
            )}

            {step === 'account' && (
              <>
                <p className="auth-intro">
                  Create a seller account to set up your shop.
                </p>
                <form className="auth-form" onSubmit={submitAccount} noValidate>
                  <label htmlFor="seller-name">Name</label>
                  <input
                    autoComplete="name"
                    id="seller-name"
                    onChange={(event) =>
                      updateRegistration('name', event.target.value)
                    }
                    required
                    value={registration.name}
                  />

                  <label htmlFor="seller-email">Email address</label>
                  <input
                    autoComplete="email"
                    id="seller-email"
                    onChange={(event) =>
                      updateRegistration('email', event.target.value)
                    }
                    required
                    type="email"
                    value={registration.email}
                  />

                  <label htmlFor="seller-phone">Phone number</label>
                  <div className="seller-phone-field">
                    <div className="seller-country-picker">
                      <button
                        aria-expanded={isPhoneCountryOpen}
                        aria-haspopup="listbox"
                        aria-label="Phone country code"
                        className="seller-phone-country-trigger"
                        onClick={() => setIsPhoneCountryOpen((open) => !open)}
                        type="button"
                      >
                        <img
                          alt=""
                          height="18"
                          src={`https://flagcdn.com/w20/${selectedPhoneCountry[0].toLowerCase()}.png`}
                          width="20"
                        />
                        <span>{selectedPhoneCountry[1]}</span>
                        <span className="seller-phone-dial-code">
                          {selectedPhoneCountry[2]}
                        </span>
                        <span aria-hidden="true" className="seller-country-chevron">
                          {isPhoneCountryOpen ? '⌃' : '⌄'}
                        </span>
                      </button>
                      {isPhoneCountryOpen && (
                        <div className="seller-country-menu" role="listbox">
                          <input
                            aria-label="Search countries"
                            autoFocus
                            className="seller-country-search"
                            onChange={(event) =>
                              setPhoneCountrySearch(event.target.value)
                            }
                            placeholder="Search countries"
                            type="search"
                            value={phoneCountrySearch}
                          />
                          <div className="seller-country-options">
                            {filteredPhoneCountries.map(
                              ([code, label, dialCode]) => (
                                <button
                                  aria-selected={code === phoneCountryCode}
                                  className="seller-country-option"
                                  key={code}
                                  onClick={() => {
                                    setPhoneCountryCode(code);
                                    setPhoneCountrySearch('');
                                    setIsPhoneCountryOpen(false);
                                  }}
                                  role="option"
                                  type="button"
                                >
                                  <img
                                    alt=""
                                    height="18"
                                    src={`https://flagcdn.com/w20/${code.toLowerCase()}.png`}
                                    width="20"
                                  />
                                  <span>{label}</span>
                                  <span className="seller-phone-dial-code">
                                    {dialCode}
                                  </span>
                                  {code === phoneCountryCode && (
                                    <span aria-hidden="true" className="seller-country-check">
                                      ✓
                                    </span>
                                  )}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <input
                      autoComplete="tel-national"
                      id="seller-phone"
                      inputMode="tel"
                      onChange={(event) => setPhoneNumber(event.target.value)}
                      placeholder="555 0100"
                      required
                      type="tel"
                      value={phoneNumber}
                    />
                  </div>

                  <label htmlFor="seller-country">Country</label>
                  <div className="seller-country-picker">
                    <button
                      aria-expanded={isCountryOpen}
                      aria-haspopup="listbox"
                      aria-label="Country"
                      className="seller-phone-country-trigger"
                      id="seller-country"
                      onClick={() => setIsCountryOpen((open) => !open)}
                      type="button"
                    >
                      <img
                        alt=""
                        height="18"
                        src={`https://flagcdn.com/w20/${selectedCountry[0].toLowerCase()}.png`}
                        width="20"
                      />
                      <span>
                        {selectedCountry?.[1] ?? 'Select your country'}
                      </span>
                      <span aria-hidden="true" className="seller-country-chevron">
                        {isCountryOpen ? '^' : 'v'}
                      </span>
                    </button>
                    {isCountryOpen && (
                      <div className="seller-country-menu" role="listbox">
                        <input
                          aria-label="Search countries"
                          autoFocus
                          className="seller-country-search"
                          onChange={(event) => setCountrySearch(event.target.value)}
                          placeholder="Search countries"
                          type="search"
                          value={countrySearch}
                        />
                        <div className="seller-country-options">
                          {filteredCountries.map(([code, label]) => (
                            <button
                              aria-selected={code === registration.country}
                              className="seller-country-option seller-country-option--plain"
                              key={code}
                              onClick={() => {
                                updateRegistration('country', code);
                                setCountrySearch('');
                                setIsCountryOpen(false);
                              }}
                              role="option"
                              type="button"
                            >
                              <img
                                alt=""
                                height="18"
                                src={`https://flagcdn.com/w20/${code.toLowerCase()}.png`}
                                width="20"
                              />
                              <span>{label}</span>
                              {code === registration.country && (
                                <span aria-hidden="true" className="seller-country-check">
                                  ✓
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <label htmlFor="seller-password">Password</label>
                  <PasswordInput
                    autoComplete="new-password"
                    id="seller-password"
                    onChange={(event) =>
                      updateRegistration('password', event.target.value)
                    }
                    required
                    type="password"
                    value={registration.password}
                  />

                  <button
                    className="auth-submit"
                    disabled={isSubmitting}
                    type="submit"
                  >
                    {isSubmitting ? 'Sending code…' : 'Send verification code'}
                  </button>
                </form>
              </>
            )}

            {step === 'verification' && (
              <>
                <p className="auth-intro">
                  Enter the six-digit verification code sent to{' '}
                  {registration.email}.
                </p>
                <form
                  className="auth-form"
                  onSubmit={submitVerification}
                  noValidate
                >
                  <label htmlFor="seller-otp">Verification code</label>
                  <div
                    role="group"
                    aria-label="Six-digit verification code"
                    className="seller-otp-inputs"
                  >
                    {Array.from({ length: 6 }, (_, index) => (
                      <input
                        aria-label={`Verification digit ${index + 1}`}
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        className="seller-otp-input"
                        inputMode="numeric"
                        key={index}
                        maxLength={1}
                        onChange={(event) => updateOtpDigit(index, event.target.value)}
                        onKeyDown={(event) => handleOtpKeyDown(index, event)}
                        onPaste={handleOtpPaste}
                        ref={(element) => {
                          otpInputRefs.current[index] = element;
                        }}
                        required={index === 0}
                        id={index === 0 ? 'seller-otp' : undefined}
                        onFocus={(event) => event.target.select()}
                        value={otp[index]?.trim() ?? ''}
                      />
                    ))}
                  </div>
                  <button
                    className="auth-submit"
                    disabled={isSubmitting}
                    type="submit"
                  >
                    {isSubmitting ? 'Verifying…' : 'Verify and continue'}
                  </button>
                  <button
                    className="auth-secondary"
                    disabled={isSubmitting}
                    onClick={() => {
                      setStep('account');
                      setError('');
                    }}
                    type="button"
                  >
                    Back to account details
                  </button>
                </form>
              </>
            )}

            {step === 'shop' && (
              <>
                <p className="auth-intro">
                  {seller
                    ? `Welcome, ${seller.name}. Add the basic details for your shop.`
                    : 'Sign in as a seller to create your shop.'}
                </p>
                <form className="auth-form" onSubmit={submitShop} noValidate>
                  <label htmlFor="shop-name">Shop name *</label>
                  <input
                    autoComplete="organization"
                    id="shop-name"
                    onChange={(event) => updateShop('name', event.target.value)}
                    required
                    value={shopValues.name}
                  />

                  <label htmlFor="shop-bio">Bio (maximum 100 words) *</label>
                  <input
                    id="shop-bio"
                    onChange={(event) => updateShop('bio', event.target.value)}
                    required
                    value={shopValues.bio}
                  />

                  <label htmlFor="shop-address">Address *</label>
                  <input
                    autoComplete="street-address"
                    id="shop-address"
                    onChange={(event) =>
                      updateShop('address', event.target.value)
                    }
                    required
                    value={shopValues.address}
                  />

                  <label htmlFor="shop-opening-hours">Opening hours *</label>
                  <input
                    id="shop-opening-hours"
                    onChange={(event) =>
                      updateShop('opening_hours', event.target.value)
                    }
                    placeholder="Mon-Fri: 9am-6pm"
                    required
                    value={shopValues.opening_hours}
                  />

                  <label htmlFor="shop-website">Website</label>
                  <input
                    autoComplete="url"
                    id="shop-website"
                    onChange={(event) =>
                      updateShop('website', event.target.value)
                    }
                    type="url"
                    value={shopValues.website}
                  />

                  <label htmlFor="shop-category">Category *</label>
                  <select
                    id="shop-category"
                    onChange={(event) =>
                      updateShop('category', event.target.value)
                    }
                    required
                    value={shopValues.category}
                  >
                    <option value="">Select a category</option>
                    {shopCategories.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>

                  <button
                    className="auth-submit"
                    disabled={isSubmitting || !seller}
                    type="submit"
                  >
                    {isSubmitting ? 'Creating shop…' : 'Create shop'}
                  </button>
                </form>
              </>
            )}

            {step === 'connect' && createdShop && (
              <div className="seller-withdraw-card" role="status">
                <h2>Withdraw method</h2>
                <button
                  className="seller-stripe-connect-button"
                  disabled={isSubmitting}
                  onClick={async () => {
                    setError('');
                    setIsSubmitting(true);
                    try {
                      const { url } = await createStripeConnectLink();
                      window.location.assign(url);
                    } catch (requestError) {
                      setError(getSellerApiErrorMessage(requestError));
                      setIsSubmitting(false);
                    }
                  }}
                  type="button"
                >
                  <span aria-label="Stripe" className="seller-stripe-mark">S</span>
                  {isSubmitting ? 'Opening Stripe…' : 'Connect Stripe'}
                </button>
                <button
                  className="auth-secondary seller-sign-out"
                  disabled={isSubmitting}
                  onClick={signOut}
                  type="button"
                >
                  {isSubmitting ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            )}
          </>
        )}

        <p className="auth-switch">
          Already a seller? <Link href="/login">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
