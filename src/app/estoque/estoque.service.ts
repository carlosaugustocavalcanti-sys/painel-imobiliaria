import { Injectable, computed, signal } from '@angular/core';
import { montarLinhas } from './busca';
import { Estoque } from './modelo';

/**
 * Carrega public/dados/estoque.json e expõe prédios e linhas de busca.
 * Quando a aba volta a ficar visível (ou a cada 10 min aberta), confere se há
 * versão nova publicada e troca os dados sem recarregar a página.
 */
@Injectable({ providedIn: 'root' })
export class EstoqueService {
  readonly estoque = signal<Estoque | null>(null);
  readonly erro = signal<string | null>(null);
  readonly carregando = computed(() => !this.estoque() && !this.erro());

  readonly predios = computed(() => this.estoque()?.predios ?? []);
  readonly linhas = computed(() => montarLinhas(this.predios()));
  readonly predioPorId = computed(() => new Map(this.predios().map((p) => [p.id, p])));
  /** Todas as tabelas de origem citadas, para o filtro "Tabela". */
  readonly fontes = computed(() =>
    [...new Set(this.linhas().flatMap((l) => [l.u, ...(l.u.outras ?? [])].map((r) => r.fonte).filter((f): f is string => !!f)))].sort(
      (a, b) => a.localeCompare(b, 'pt-BR'),
    ),
  );

  private versao: string | null = null;
  private ultimaConferencia = 0;

  constructor() {
    this.carregar();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.conferirAtualizacao();
      });
      setInterval(() => {
        if (document.visibilityState === 'visible') this.conferirAtualizacao();
      }, 10 * 60 * 1000);
    }
  }

  async carregar() {
    this.erro.set(null);
    try {
      const r = await fetch('dados/estoque.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      this.versao = r.headers.get('etag') ?? r.headers.get('last-modified');
      this.ultimaConferencia = Date.now();
      this.estoque.set(await r.json());
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : String(e));
    }
  }

  /** Troca os dados se o arquivo publicado mudou; falhas aqui não mostram erro (os dados atuais continuam). */
  async conferirAtualizacao() {
    if (!this.estoque() || Date.now() - this.ultimaConferencia < 60 * 1000) return;
    this.ultimaConferencia = Date.now();
    try {
      const r = await fetch('dados/estoque.json', { cache: 'no-cache' });
      if (!r.ok) return;
      const versao = r.headers.get('etag') ?? r.headers.get('last-modified');
      if (versao && versao === this.versao) return;
      this.versao = versao;
      this.estoque.set(await r.json());
    } catch {
      /* sem rede: mantém o que já está na tela */
    }
  }
}
