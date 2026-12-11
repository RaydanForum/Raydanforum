import { supabase } from './supabase';

/**
 * Ask the newsletter-send Edge Function to process the queue now instead of
 * waiting for the next scheduler tick (at most one minute). Fire and forget:
 * the scheduler retries anyway if this call fails.
 */
export function kickNewsletterQueue(): void {
  supabase.functions
    .invoke('newsletter-send', { body: { action: 'process' } })
    .then(({ error }) => {
      if (error) console.warn('Newsletter queue kick failed (the scheduler will retry):', error);
    })
    .catch((error) => console.warn('Newsletter queue kick failed (the scheduler will retry):', error));
}

export interface ArticleCampaign {
  article_id: string;
  status: 'queued' | 'sending' | 'sent' | 'failed' | 'cancelled';
  sent_count: number;
  total_recipients: number;
  completed_at: string | null;
  created_at: string;
}
