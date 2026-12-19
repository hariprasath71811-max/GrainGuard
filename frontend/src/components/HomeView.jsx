import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AnimatedButton } from '@/components/ui/button-6';

export default function HomeView({ onGoDashboard }) {
  return (
    <section className="mx-auto flex min-h-[calc(100vh-65px)] max-w-6xl flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl lg:leading-[1.1]">
          Smart Moisture Monitoring for Safe Grain Storage
        </h1>

        <p className="mt-5 max-w-xl text-base leading-relaxed text-gray-400 sm:text-lg">
          Prevent fungal spoilage, mycotoxin growth, and post-harvest grain loss
          using real-time ESP32 pulsed-excitation probe telemetry, resistance
          diagnostics, and automated threshold alerts.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <AnimatedButton type="button" variant="primary" onClick={onGoDashboard}>
            Go to Dashboard
            <ArrowRight className="h-4 w-4" />
          </AnimatedButton>
        </div>
      </div>
    </section>
  );
}
