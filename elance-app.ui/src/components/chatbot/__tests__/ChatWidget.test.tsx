import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChatWidget, ChatMarkdown } from '@/components/chatbot';
import { chatbotService } from '@/services/chatbot.service';
import { useChatbotStore } from '@/store/use-chatbot-store';

vi.mock('next/navigation', () => ({
  usePathname: () => '/solutions',
}));

describe('ChatMarkdown XSS safety & rendering', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders headings, bold text, lists, tables, and safe links including tel: without dangerouslySetInnerHTML', () => {
    render(
      <ChatMarkdown
        content={`## Offre Élancé\n\n- **Tarif** : 450 DT HT/an\n- Voir [Contact](/contact) ou [+216 51 625 352](tel:+21651625352)\n\n| Formule | Tarif |\n| --- | --- |\n| Standard | 450 DT |`}
      />
    );

    expect(screen.getByText('Offre Élancé')).toBeInTheDocument();
    expect(screen.getByText('Tarif')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Contact' });
    expect(link).toHaveAttribute('href', '/contact');
    const phoneLink = screen.getByRole('link', { name: '+216 51 625 352' });
    expect(phoneLink).toHaveAttribute('href', 'tel:+21651625352');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Standard')).toBeInTheDocument();
  });

  it('strips unsafe javascript: links to plain text', () => {
    render(<ChatMarkdown content={`Cliquez [ici](javascript:alert(1)) pour tester.`} />);
    expect(screen.queryByRole('link', { name: 'ici' })).not.toBeInTheDocument();
    expect(screen.getByText(/Cliquez/)).toBeInTheDocument();
  });
});

describe('ChatWidget & ChatLauncher', () => {
  beforeEach(() => {
    useChatbotStore.setState({
      isOpen: false,
      isMinimized: false,
      hasUnreadWelcome: true,
      messages: [],
    });

    vi.spyOn(chatbotService, 'checkHealth').mockResolvedValue({
      status: 'online',
      configured: true,
      knowledgeBaseDocs: 5,
      model: 'openai/gpt-oss-120b',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('opens the chat window on launcher click, displays welcome message and suggested questions', async () => {
    render(<ChatWidget />);

    const launcher = screen.getByRole('button', { name: /Ouvrir l'assistant IA Élancé/i });
    expect(launcher).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(launcher);

    expect(await screen.findByRole('dialog', { name: /Assistant Élancé IA/i })).toBeInTheDocument();
    expect(screen.getByText(/En ligne/i)).toBeInTheDocument();
    expect(screen.getByText(/Quels sont les modules disponibles dans Élancé/i)).toBeInTheDocument();
    expect(screen.getByText(/Quels sont les tarifs de l'abonnement/i)).toBeInTheDocument();
    expect(screen.getByText(/Comment demander une démonstration/i)).toBeInTheDocument();
  });

  it('streams assistant response and displays retrieved document sources', async () => {
    vi.spyOn(chatbotService, 'streamMessage').mockImplementation(async (_params, callbacks) => {
      callbacks.onSources?.([
        {
          id: '01-plateforme-elance.md#2',
          title: 'Présentation de la plateforme Élancé by ACYA',
          section: "Tarification et conditions d'abonnement",
          fileName: '01-plateforme-elance.md',
          snippet: "Socle Standard : 450 DT HT / an, 1 Module : 600 DT HT / an, Tous les modules : 800 DT HT / an.",
        },
      ]);
      callbacks.onDelta("L'offre annuelle démarre à **450 DT HT / an**.");
      callbacks.onDone?.();
    });

    render(<ChatWidget />);

    fireEvent.click(screen.getByRole('button', { name: /Ouvrir l'assistant IA Élancé/i }));
    fireEvent.click(screen.getByRole('button', { name: /Quels sont les tarifs de l'abonnement/i }));

    expect(await screen.findByText('450 DT HT / an')).toBeInTheDocument();
    const sourcesBtn = screen.getByRole('button', { name: /1 source consultée/i });
    fireEvent.click(sourcesBtn);
    expect(screen.getByText("Tarification et conditions d'abonnement")).toBeInTheDocument();
  });

  it('handles API errors gracefully and shows a retry action', async () => {
    vi.spyOn(chatbotService, 'streamMessage').mockImplementation(async (_params, callbacks) => {
      callbacks.onError('Le service IA est temporairement indisponible.');
    });

    render(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir l'assistant IA Élancé/i }));

    const input = screen.getByLabelText(/Votre message à l'assistant IA/i);
    fireEvent.change(input, { target: { value: 'Bonjour' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer le message/i }));

    expect(await screen.findByText(/temporairement indisponible/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Réessayer/i })).toBeInTheDocument();
  });

  it('minimizes cleanly when pressing Escape', async () => {
    render(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir l'assistant IA Élancé/i }));
    expect(await screen.findByRole('dialog', { name: /Assistant Élancé IA/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Assistant Élancé IA/i })).not.toBeInTheDocument();
    });
  });
});
