import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { WalletApiService, Transaction, PageResponse } from '../../../core/services/wallet-api.service';
import { BalanceStore } from '../../../core/state/balance-store';
import { ToastService } from '../../../shared/toast/toast.service';
import { LoaderService } from '../../../shared/loader/loader.service';
import { XofPipe } from '../../../shared/pipes/xof.pipe';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, XofPipe],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit {
  private api = inject(WalletApiService);
  private toast = inject(ToastService);
  private loader = inject(LoaderService);
  balanceStore = inject(BalanceStore);

  isLoading = signal(false);
  transactionsCount = signal(0);
  recentTransactions = signal<Transaction[]>([]);
  totalIncome = signal(0);
  totalExpense = signal(0);

  // Computed signals
  balanceLabel = computed(() => {
    const balance = this.balanceStore.balance();
    return balance >= 0 ? 'Solde Positif' : 'Solde Négatif';
  });

  ngOnInit() {
    this.loadTransactions();
  }

  loadTransactions() {
    const phone = this.balanceStore.currentPhone();
    if (!phone) {
      this.toast.showError('Numéro de téléphone non défini');
      return;
    }

    this.isLoading.set(true);
    this.loader.show();

    this.api.getTransactions(phone, 0, 10).subscribe({
      next: (data: PageResponse<Transaction>) => {
        // ✅ Gérer le cas où data est null ou undefined
        const transactions = data?.content || [];
        const totalElements = data?.totalElements || 0;
        
        this.transactionsCount.set(totalElements);
        this.recentTransactions.set(transactions.slice(0, 10));
        this.calculateTotals(transactions);
        this.createChart(transactions);
        
        this.isLoading.set(false);
        this.loader.hide();
        
        if (totalElements === 0) {
          this.toast.show('Aucune transaction trouvée', 'info');
        }
      },
      error: (err: any) => {
        this.isLoading.set(false);
        this.loader.hide();
        console.error('❌ Erreur chargement transactions:', err);
        // ✅ Ne pas afficher d'erreur pour 404
        if (err?.message && !err.message.includes('404')) {
          this.toast.showError('Erreur lors du chargement des transactions');
        }
      }
    });
  }

  calculateTotals(transactions: Transaction[]): void {
    let income = 0;
    let expense = 0;

    transactions.forEach(tx => {
      if (tx.type === 'DEPOSIT' || tx.type === 'TRANSFER') {
        income += tx.amount;
      } else if (tx.type === 'WITHDRAWAL') {
        expense += tx.amount;
      }
    });

    this.totalIncome.set(income);
    this.totalExpense.set(expense);
  }

  createChart(transactions: Transaction[]): void {
    // ✅ Implémentation du graphique si nécessaire
    // Pour maintenant, juste un placeholder
    console.log('📊 Chart created with', transactions.length, 'transactions');
  }
}