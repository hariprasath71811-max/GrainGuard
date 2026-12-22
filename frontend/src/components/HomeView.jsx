import React from 'react';
import { ArrowRight, Bug, Layers, Zap } from 'lucide-react';
import { AnimatedButton } from '@/components/ui/button-6';

export default function HomeView({ onGoDashboard }) {
  return (
    <section className="mx-auto flex min-h-[calc(100vh-65px)] max-w-6xl flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl lg:leading-[1.1]">
          Smart Moisture Monitoring for Safe Grain Storage
        </h1>

        <p className="mt-5 max-w-xl text-base leading-relaxed text-gray-400 sm:text-lg">
          Prevent fungal spoilage, insect outbreaks, and post-harvest grain loss
          using a 0.01s anti-corrosion ESP32 probe, 2-step warehouse lot
          sampling, and instant Telegram audit reports.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <AnimatedButton type="button" variant="primary" onClick={onGoDashboard}>
            Go to Dashboard
            <ArrowRight className="h-4 w-4" />
          </AnimatedButton>
        </div>
      </div>

      <div className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#2F392D] bg-[#222921] p-5">
          <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#628141]/50 bg-[#628141]/20 text-[#8BAE66]">
            <Zap className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-bold text-white">0.01s Anti-Corrosion Probe</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-gray-400">
            Pulses power ON for only 10 ms per reading and stays OFF 98% of the
            time so metal probe strips do not rust in damp grain.
          </p>
        </div>

        <div className="rounded-2xl border border-[#2F392D] bg-[#222921] p-5">
          <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#EBD5AB]/40 bg-[#EBD5AB]/10 text-[#EBD5AB]">
            <Bug className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-bold text-white">Insect &amp; Crop Thresholds</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-gray-400">
            Combines moisture, temperature, and humidity against crop limits
            (Paddy 14%, Wheat 12%, Maize 13%, Pulses 11%) to flag insect risk early.
          </p>
        </div>

        <div className="rounded-2xl border border-[#2F392D] bg-[#222921] p-5">
          <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#628141]/50 bg-[#628141]/20 text-[#8BAE66]">
            <Layers className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-bold text-white">2-Step Warehouse Scaling</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-gray-400">
            Sample a fast lot subset at unloading + place fixed hotspot nodes in
            bottom-corner stacks, with one-tap Telegram PNG audit cards.
          </p>
        </div>
      </div>
    </section>
  );
}
