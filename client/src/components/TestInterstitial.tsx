import { useEffect, useState } from 'react';

const messages = [
  "Sending your bridge to the test lab...",
  "Let's see what this can hold.",
  "Time to add some weight.",
  "Calculating structural integrity...",
  "Preparing the stress test...",
];

interface TestInterstitialProps {
  onComplete: () => void;
}

export default function TestInterstitial({ onComplete }: TestInterstitialProps) {
  const [message] = useState(() => messages[Math.floor(Math.random() * messages.length)]);
  const [dots, setDots] = useState('');

  useEffect(() => {
    const interval = setInterval(() => {
      setDots((prev) => (prev.length >= 3 ? '' : prev + '.'));
    }, 400);

    const timeout = setTimeout(() => {
      onComplete();
    }, 1500);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="text-center p-8 animate-in fade-in duration-300">
        <div className="w-16 h-16 mx-auto mb-6 relative">
          <div className="absolute inset-0 border-4 border-primary/30 rounded-full" />
          <div className="absolute inset-0 border-4 border-t-primary rounded-full animate-spin" />
        </div>
        <p className="text-xl font-medium text-white">
          {message}<span className="inline-block w-6 text-left">{dots}</span>
        </p>
      </div>
    </div>
  );
}
