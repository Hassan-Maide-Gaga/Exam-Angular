import { Component, EventEmitter, Input, Output, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WalletApiService, Wallet } from '../../../core/services/wallet-api.service';
import { ToastService } from '../../../shared/toast/toast.service';

@Component({
  selector: 'app-wallet-operations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="modal-overlay" (click)="close.emit()">
      <div class="modal-content" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h2>Opération sur le compte</h2>
          <button class="close-btn" (click)="close.emit()">✕</button>
        </div>
        
        <div class="wallet-info">
          <div class="info-row">
            <span class="label">Titulaire</span>
            <span class="value">{{ wallet.email }}</span>
          </div>
          <div class="info-row">
            <span class="label">Téléphone</span>
            <span class="value">{{ wallet.phoneNumber }}</span>
          </div>
          <div class="info-row">
            <span class="label">Solde actuel</span>
            <span class="value balance">{{ wallet.balance | number:'1.0-0' }} CFA</span>
          </div>
        </div>
        
        <div class="form-group">
          <label>Type d'opération</label>
          <div class="type-selector">
            <button 
              class="type-btn"
              [class.active]="type === 'DEPOSIT'"
              (click)="type = 'DEPOSIT'">
              📥 Dépôt
            </button>
            <button 
              class="type-btn"
              [class.active]="type === 'WITHDRAW'"
              (click)="type = 'WITHDRAW'">
              📤 Retrait
            </button>
          </div>
        </div>
        
        <div class="form-group">
          <label>Montant (CFA)</label>
          <div class="amount-input-group">
            <input 
              type="number" 
              [(ngModel)]="amount" 
              class="form-control"
              [class.invalid]="amount > 0 && !isAmountValid()"
              placeholder="0"
              min="1"
              step="100">
            <div class="quick-amounts">
              <button *ngFor="let quickAmount of quickAmounts" 
                      (click)="setAmount(quickAmount)"
                      class="quick-btn">
                {{ quickAmount | number }}
              </button>
            </div>
          </div>
          <small *ngIf="amount > 0 && !isAmountValid()" class="error-text">
            {{ getErrorMessage() }}
          </small>
          <small *ngIf="type === 'WITHDRAW' && amount > 0 && isAmountValid()" class="info-text">
            Frais de retrait: {{ calculateFee() | number }} CFA
          </small>
        </div>
        
        <div class="modal-actions">
          <button class="btn btn-secondary" (click)="close.emit()">Annuler</button>
          <button 
            class="btn btn-primary" 
            (click)="submit()"
            [disabled]="!isAmountValid() || isSubmitting()">
            <span *ngIf="!isSubmitting()">Confirmer</span>
            <span *ngIf="isSubmitting()">Traitement en cours...</span>
          </button>
        </div>
        
        <div *ngIf="errorMessage()" class="error-banner">
          {{ errorMessage() }}
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0,0,0,0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      animation: fadeIn 0.2s;
    }
    .modal-content {
      background: white;
      padding: 30px;
      border-radius: 16px;
      max-width: 500px;
      width: 90%;
      max-height: 90vh;
      overflow-y: auto;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
      animation: slideUp 0.3s;
    }
    .modal-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }
    .modal-header h2 {
      margin: 0;
      color: #1a237e;
    }
    .close-btn {
      background: none;
      border: none;
      font-size: 24px;
      cursor: pointer;
      color: #999;
      padding: 0 8px;
    }
    .close-btn:hover {
      color: #333;
    }
    .wallet-info {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 8px;
      margin-bottom: 20px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      padding: 5px 0;
    }
    .info-row .label {
      color: #666;
    }
    .info-row .value {
      font-weight: 500;
    }
    .info-row .value.balance {
      color: #1a237e;
      font-weight: 700;
      font-size: 1.1em;
    }
    .form-group {
      margin-bottom: 20px;
    }
    .form-group label {
      display: block;
      margin-bottom: 8px;
      font-weight: 500;
      color: #333;
    }
    .type-selector {
      display: flex;
      gap: 10px;
    }
    .type-btn {
      flex: 1;
      padding: 10px;
      border: 2px solid #e0e0e0;
      border-radius: 8px;
      background: white;
      cursor: pointer;
      transition: all 0.3s;
      font-size: 14px;
    }
    .type-btn:hover {
      border-color: #1a237e;
    }
    .type-btn.active {
      border-color: #1a237e;
      background: #e8eaf6;
      color: #1a237e;
      font-weight: 600;
    }
    .amount-input-group {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .form-control {
      width: 100%;
      padding: 12px;
      border: 2px solid #e0e0e0;
      border-radius: 8px;
      font-size: 18px;
      transition: border-color 0.3s;
    }
    .form-control:focus {
      outline: none;
      border-color: #1a237e;
    }
    .form-control.invalid {
      border-color: #c62828;
    }
    .quick-amounts {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .quick-btn {
      padding: 6px 12px;
      background: #f0f0f0;
      border: 1px solid #ddd;
      border-radius: 20px;
      cursor: pointer;
      font-size: 12px;
      transition: all 0.2s;
    }
    .quick-btn:hover {
      background: #e8eaf6;
      border-color: #1a237e;
    }
    .error-text {
      color: #c62828;
      font-size: 12px;
      display: block;
      margin-top: 5px;
    }
    .info-text {
      color: #1a237e;
      font-size: 12px;
      display: block;
      margin-top: 5px;
    }
    .modal-actions {
      display: flex;
      gap: 10px;
      margin-top: 20px;
    }
    .btn {
      flex: 1;
      padding: 12px;
      border: none;
      border-radius: 8px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.3s;
    }
    .btn-secondary {
      background: #f0f0f0;
      color: #333;
    }
    .btn-secondary:hover {
      background: #e0e0e0;
    }
    .btn-primary {
      background: #1a237e;
      color: white;
    }
    .btn-primary:hover:not(:disabled) {
      background: #0d47a1;
    }
    .btn-primary:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .error-banner {
      margin-top: 15px;
      padding: 10px;
      background: #f8d7da;
      color: #721c24;
      border-radius: 8px;
      border: 1px solid #f5c6cb;
    }
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes slideUp {
      from { transform: translateY(20px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
  `]
})
export class WalletOperationsComponent {
  @Input() wallet!: Wallet;
  @Output() close = new EventEmitter();
  @Output() done = new EventEmitter();
  
  private api = inject(WalletApiService);
  private toast = inject(ToastService);

  type: 'DEPOSIT' | 'WITHDRAW' = 'DEPOSIT';
  amount: number = 0;
  isSubmitting = signal<boolean>(false);
  errorMessage = signal<string>('');
  
  // ✅ Montants rapides
  quickAmounts = [1000, 5000, 10000, 25000, 50000, 100000];
  
  // ✅ Frais de retrait (1% plafonné à 500 CFA)
  private readonly WITHDRAWAL_FEE_RATE = 0.01;
  private readonly MAX_FEE = 500;

  // ✅ Validation du montant
  isAmountValid = computed(() => {
    if (this.amount <= 0) return false;
    
    if (this.type === 'WITHDRAW') {
      const totalWithFees = this.amount + this.calculateFee();
      return totalWithFees <= this.wallet.balance;
    }
    
    return true;
  });

  // ✅ Calcul des frais
  calculateFee(): number {
    if (this.type !== 'WITHDRAW') return 0;
    const fee = this.amount * this.WITHDRAWAL_FEE_RATE;
    return Math.min(fee, this.MAX_FEE);
  }

  // ✅ Message d'erreur
  getErrorMessage(): string {
    if (this.amount <= 0) return 'Le montant doit être supérieur à 0';
    
    if (this.type === 'WITHDRAW') {
      const totalWithFees = this.amount + this.calculateFee();
      if (totalWithFees > this.wallet.balance) {
        return `Solde insuffisant. Montant total avec frais: ${totalWithFees.toFixed(0)} CFA`;
      }
    }
    
    return '';
  }

  // ✅ Définir un montant rapide
  setAmount(value: number): void {
    this.amount = value;
  }

  // ✅ Soumettre l'opération
  submit() {
    // ✅ Validation
    if (!this.wallet.id) {
      this.errorMessage.set('Wallet invalide');
      return;
    }
    
    if (this.amount <= 0) {
      this.errorMessage.set('Veuillez saisir un montant valide');
      return;
    }
    
    if (!this.isAmountValid()) {
      this.errorMessage.set(this.getErrorMessage());
      return;
    }

    // ✅ Confirmation pour les retraits importants
    if (this.type === 'WITHDRAW' && this.amount > 100000) {
      const confirmMsg = `Attention: Vous allez retirer ${this.amount.toFixed(0)} CFA avec des frais de ${this.calculateFee().toFixed(0)} CFA. Confirmez-vous ?`;
      if (!confirm(confirmMsg)) {
        return;
      }
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');


    // ✅ LIAISON 1: POST /api/wallets/{id}/deposit
    // ✅ LIAISON 2: POST /api/wallets/withdraw
    const req = this.type === 'DEPOSIT' 
      ? this.api.deposit(this.wallet.id!, { amount: this.amount, paymentMethod: 'CREDIT_CARD' })
      : this.api.withdraw(this.wallet.phoneNumber, this.amount);
      
    req.subscribe({
      next: (response) => {
        this.isSubmitting.set(false);
        const operationType = this.type === 'DEPOSIT' ? 'Dépôt' : 'Retrait';
        this.toast.showSuccess(`${operationType} de ${this.amount.toFixed(0)} CFA effectué avec succès ! ✅`);
        this.done.emit(response);
        this.close.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const errorMsg = err.error?.message || 'Erreur lors de l\'opération';
        this.errorMessage.set(errorMsg);
        this.toast.showError(errorMsg);
        console.error('❌ Erreur opération:', err);
      }
    });
  }
}