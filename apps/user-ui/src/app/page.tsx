import Link from 'next/link';

export default function HomePage() {
  return (
    <main id="top" className="shell-home">
      <h1>Thoughtful finds, everyday.</h1>
      <Link href="/products">Browse products <span aria-hidden="true">→</span></Link>
    </main>
  );
}
