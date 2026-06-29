import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpHeaders } from '@angular/common/http';
import { Observable, throwError, of } from 'rxjs';
import { catchError, timeout, tap, map, retry } from 'rxjs/operators';

// ==========================================
// MODELS
// ==========================================

export interface Wallet {
  id: number;
  code: string;
  phoneNumber: string;
  email: string;
  balance: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface WalletRequest {
  phoneNumber: string;
  email: string;
  initialBalance: number;
  code?: string;
  currency?: string;
}

export interface Transaction {
  id: number;
  reference: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER' | 'PAYMENT';
  amount: number;
  fee: number;
  description: string;
  transactionDate: string;
  recipientPhone?: string;
  serviceName?: string;
}

export interface TransferRequest {
  senderPhone: string;
  receiverPhone: string;
  amount: number;
}

export interface DepositRequest {
  amount: number;
  paymentMethod: 'CREDIT_CARD' | 'WALLET_TARGET';
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface Invoice {
  id: string;
  reference: string;
  amount: number;
  description: string;
  dueDate: string;
  status: 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELLED';
  walletId?: string;
  createdAt?: string;
}

// ==========================================
// SERVICE
// ==========================================

@Injectable({ providedIn: 'root' })
export class WalletApiService {
  // ✅ URL de base avec proxy
  private readonly BASE_URL = '/api/wallets';
  private readonly EXTERNAL_URL = '/api/external';
  private readonly ADMIN_URL = '/api/admin';
  
  private http = inject(HttpClient);
  
  // ✅ Configuration
  private readonly TIMEOUT = 30000;
  private readonly RETRY_COUNT = 2;
  private readonly SEED_TIMEOUT = 60000;

  // ==========================================
  // AGENT ENDPOINTS (Admin)
  // ==========================================
  
  /**
   * Récupérer la liste paginée des wallets
   * GET /api/wallets?page=&size=&search=
   */
  getWallets(page: number = 0, size: number = 10, search?: string): Observable<PageResponse<Wallet>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    if (search) {
      params = params.set('search', search);
    }
    
    console.log(`📤 [API] getWallets: page=${page}, size=${size}${search ? `, search=${search}` : ''}`);
    
    return this.http.get<PageResponse<Wallet>>(this.BASE_URL, { params })
      .pipe(
        timeout(this.TIMEOUT),
        retry(this.RETRY_COUNT),
        tap(response => {
          const count = response?.content?.length || 0;
          console.log(`✅ [API] ${count} wallets chargés sur ${response?.totalElements || 0}`);
        }),
        catchError(this.handleError)
      );
  }

  /**
   * Créer un nouveau wallet
   * POST /api/wallets
   */
  createWallet(wallet: WalletRequest): Observable<Wallet> {
    console.log(`📤 [API] createWallet: ${wallet.phoneNumber}`);
    
    return this.http.post<Wallet>(this.BASE_URL, wallet)
      .pipe(
        timeout(this.TIMEOUT),
        tap(response => console.log(`✅ [API] Wallet créé: ${response.code}`)),
        catchError(this.handleError)
      );
  }

  /**
   * Rechercher un wallet par téléphone
   * GET /api/wallets/{phone}
   */
  getWalletByPhone(phone: string): Observable<Wallet | null> {
    const formattedPhone = this.formatPhoneNumber(phone);
    console.log(`📤 [API] getWalletByPhone: ${formattedPhone}`);
    
    return this.http.get<Wallet>(`${this.BASE_URL}/${formattedPhone}`)
      .pipe(
        timeout(this.TIMEOUT),
        tap(response => console.log(`✅ [API] Wallet trouvé: ${response.code}`)),
        catchError((error) => {
          // ✅ Si 404, retourner null au lieu d'une erreur
          if (error.status === 404) {
            console.warn(`⚠️ [API] Wallet non trouvé: ${formattedPhone}`);
            return of(null);
          }
          return this.handleError(error);
        })
      );
  }

  /**
   * Rechercher un wallet par ID
   * GET /api/wallets/id/{id}
   */
  getWalletById(id: number): Observable<Wallet | null> {
    console.log(`📤 [API] getWalletById: ${id}`);
    
    return this.http.get<Wallet>(`${this.BASE_URL}/id/${id}`)
      .pipe(
        timeout(this.TIMEOUT),
        tap(response => console.log(`✅ [API] Wallet trouvé: ${response.code}`)),
        catchError((error) => {
          if (error.status === 404) {
            console.warn(`⚠️ [API] Wallet non trouvé: ${id}`);
            return of(null);
          }
          return this.handleError(error);
        })
      );
  }

  /**
   * Supprimer un wallet
   * DELETE /api/wallets/{id}
   */
  deleteWallet(id: number): Observable<void> {
    console.log(`📤 [API] deleteWallet: ${id}`);
    
    return this.http.delete<void>(`${this.BASE_URL}/${id}`)
      .pipe(
        timeout(this.TIMEOUT),
        tap(() => console.log(`✅ [API] Wallet supprimé: ${id}`)),
        catchError(this.handleError)
      );
  }

  // ==========================================
  // CLIENT ENDPOINTS
  // ==========================================
  
  /**
   * Récupérer le solde d'un wallet
   * GET /api/wallets/{phone}/balance
   */
  getBalance(phone: string): Observable<number> {
    const formattedPhone = this.formatPhoneNumber(phone);
    console.log(`📤 [API] getBalance: ${formattedPhone}`);
    
    return this.http.get<number>(`${this.BASE_URL}/${formattedPhone}/balance`)
      .pipe(
        timeout(this.TIMEOUT),
        retry(this.RETRY_COUNT),
        map(balance => balance || 0),
        tap(balance => console.log(`✅ [API] Solde: ${balance} CFA`)),
        catchError((error) => {
          // ✅ Si 404, retourner 0 au lieu d'une erreur
          if (error.status === 404) {
            console.warn(`⚠️ [API] Solde non trouvé pour: ${formattedPhone}`);
            return of(0);
          }
          return this.handleError(error);
        })
      );
  }

  /**
   * Récupérer l'historique des transactions
   * GET /api/wallets/{phone}/transactions?page=&size=&type=&startDate=&endDate=
   */
  getTransactions(
    phone: string, 
    page: number = 0, 
    size: number = 20,
    type?: string,
    startDate?: string,
    endDate?: string
  ): Observable<PageResponse<Transaction>> {
    const formattedPhone = this.formatPhoneNumber(phone);
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    if (type) {
      params = params.set('type', type);
    }
    if (startDate) {
      params = params.set('startDate', startDate);
    }
    if (endDate) {
      params = params.set('endDate', endDate);
    }
    
    console.log(`📤 [API] getTransactions: ${formattedPhone}, page=${page}, size=${size}${type ? `, type=${type}` : ''}`);
    
    return this.http.get<PageResponse<Transaction>>(
      `${this.BASE_URL}/${formattedPhone}/transactions`, 
      { params }
    ).pipe(
      timeout(this.TIMEOUT),
      retry(this.RETRY_COUNT),
      tap(response => {
        const count = response?.content?.length || 0;
        console.log(`✅ [API] ${count} transactions chargées sur ${response?.totalElements || 0}`);
      }),
      catchError((error) => {
        // ✅ Si 404, retourner une page vide
        if (error.status === 404) {
          console.warn(`⚠️ [API] Aucune transaction pour: ${formattedPhone}`);
          return of({
            content: [],
            totalElements: 0,
            totalPages: 0,
            size: size,
            number: page,
            first: true,
            last: true,
            empty: true
          });
        }
        return this.handleError(error);
      })
    );
  }

  /**
   * Récupérer les transactions par type
   * GET /api/wallets/{phone}/transactions/type/{type}
   */
  getTransactionsByType(phone: string, type: string): Observable<Transaction[]> {
    const formattedPhone = this.formatPhoneNumber(phone);
    console.log(`📤 [API] getTransactionsByType: ${formattedPhone}, type=${type}`);
    
    return this.http.get<Transaction[]>(`${this.BASE_URL}/${formattedPhone}/transactions/type/${type}`)
      .pipe(
        timeout(this.TIMEOUT),
        tap(transactions => console.log(`✅ [API] ${transactions.length} transactions de type ${type}`)),
        catchError((error) => {
          if (error.status === 404) {
            console.warn(`⚠️ [API] Aucune transaction de type ${type}`);
            return of([]);
          }
          return this.handleError(error);
        })
      );
  }

  // ==========================================
  // TRANSACTION ENDPOINTS
  // ==========================================
  
  /**
   * Effectuer un dépôt
   * POST /api/wallets/{walletId}/deposit
   */
  deposit(walletId: number, request: DepositRequest): Observable<Wallet> {
    console.log(`📤 [API] deposit: walletId=${walletId}, amount=${request.amount}, method=${request.paymentMethod}`);
    
    return this.http.post<Wallet>(`${this.BASE_URL}/${walletId}/deposit`, request)
      .pipe(
        timeout(this.TIMEOUT),
        tap(response => console.log(`✅ [API] Dépôt effectué, nouveau solde: ${response.balance} CFA`)),
        catchError(this.handleError)
      );
  }

  /**
   * Effectuer un retrait
   * POST /api/wallets/withdraw
   */
  withdraw(phone: string, amount: number): Observable<Wallet> {
    const formattedPhone = this.formatPhoneNumber(phone);
    console.log(`📤 [API] withdraw: ${formattedPhone}, amount=${amount}`);
    
    const payload = { 
      phoneNumber: formattedPhone, 
      amount: amount 
    };
    
    return this.http.post<Wallet>(`${this.BASE_URL}/withdraw`, payload)
      .pipe(
        timeout(this.TIMEOUT),
        tap(response => console.log(`✅ [API] Retrait effectué, nouveau solde: ${response.balance} CFA`)),
        catchError(this.handleError)
      );
  }

  /**
   * Effectuer un transfert entre wallets
   * POST /api/wallets/transfer
   */
  transfer(request: TransferRequest): Observable<void> {
    const formattedRequest = {
      senderPhone: this.formatPhoneNumber(request.senderPhone),
      receiverPhone: this.formatPhoneNumber(request.receiverPhone),
      amount: request.amount
    };
    
    console.log(`📤 [API] transfer: ${formattedRequest.senderPhone} -> ${formattedRequest.receiverPhone}, amount=${formattedRequest.amount}`);
    
    return this.http.post<void>(`${this.BASE_URL}/transfer`, formattedRequest)
      .pipe(
        timeout(this.TIMEOUT),
        tap(() => console.log(`✅ [API] Transfert effectué`)),
        catchError(this.handleError)
      );
  }

  /**
   * Payer une facture interne
   * POST /api/wallets/pay
   */
  payInvoice(payload: { walletId: string; invoiceId: string }): Observable<any> {
    console.log(`📤 [API] payInvoice: walletId=${payload.walletId}, invoiceId=${payload.invoiceId}`);
    
    return this.http.post<any>(`${this.BASE_URL}/pay`, payload)
      .pipe(
        timeout(this.TIMEOUT),
        tap(response => console.log(`✅ [API] Facture payée`)),
        catchError(this.handleError)
      );
  }

  /**
   * Payer une facture externe
   * POST /api/wallets/pay-factures
   */
  payFactures(payload: { walletId: string; factureId: string }): Observable<void> {
    console.log(`📤 [API] payFactures: walletId=${payload.walletId}, factureId=${payload.factureId}`);
    
    return this.http.post<void>(`${this.BASE_URL}/pay-factures`, payload)
      .pipe(
        timeout(this.TIMEOUT),
        tap(() => console.log(`✅ [API] Facture externe payée`)),
        catchError(this.handleError)
      );
  }

  // ==========================================
  // EXTERNAL ENDPOINTS
  // ==========================================

  /**
   * Récupérer les factures externes
   * GET /api/external/factures/{walletId}
   */
  getExternalFactures(walletId: string): Observable<Invoice[]> {
    console.log(`📤 [API] getExternalFactures: ${walletId}`);
    
    return this.http.get<Invoice[]>(`${this.EXTERNAL_URL}/factures/${walletId}`)
      .pipe(
        timeout(this.TIMEOUT),
        retry(this.RETRY_COUNT),
        tap(factures => {
          const count = factures?.length || 0;
          console.log(`✅ [API] ${count} factures externes trouvées`);
        }),
        catchError((error) => {
          if (error.status === 404) {
            console.warn(`⚠️ [API] Aucune facture externe pour: ${walletId}`);
            return of([]);
          }
          return this.handleError(error);
        })
      );
  }

  /**
   * Payer une facture externe
   * POST /api/external/factures/pay
   */
  payExternalFacture(payload: { factureId: string; walletId: string }): Observable<void> {
    console.log(`📤 [API] payExternalFacture: factureId=${payload.factureId}, walletId=${payload.walletId}`);
    
    return this.http.post<void>(`${this.EXTERNAL_URL}/factures/pay`, payload)
      .pipe(
        timeout(this.TIMEOUT),
        tap(() => console.log(`✅ [API] Facture externe payée`)),
        catchError(this.handleError)
      );
  }

  // ==========================================
  // ADMIN ENDPOINTS
  // ==========================================

  /**
   * Récupérer les statistiques globales
   * GET /api/admin/stats
   */
  getAdminStats(): Observable<any> {
    console.log(`📤 [API] getAdminStats`);
    
    return this.http.get<any>(`${this.ADMIN_URL}/stats`)
      .pipe(
        timeout(this.TIMEOUT),
        tap(stats => console.log(`✅ [API] Statistiques chargées`)),
        catchError(this.handleError)
      );
  }

  /**
   * Récupérer toutes les transactions (admin)
   * GET /api/admin/transactions?page=&size=
   */
  getAdminTransactions(page: number = 0, size: number = 50): Observable<PageResponse<Transaction>> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    console.log(`📤 [API] getAdminTransactions: page=${page}, size=${size}`);
    
    return this.http.get<PageResponse<Transaction>>(`${this.ADMIN_URL}/transactions`, { params })
      .pipe(
        timeout(this.TIMEOUT),
        tap(response => console.log(`✅ [API] ${response.content.length} transactions chargées`)),
        catchError(this.handleError)
      );
  }

  // ==========================================
  // SEED ENDPOINT
  // ==========================================
  
  /**
   * Peupler la base de données
   * POST /api/wallets/seed?numWallets=&eventsPerWallet=
   */
  seedDatabase(numWallets: number = 10, eventsPerWallet: number = 100): Observable<any> {
    const params = new HttpParams()
      .set('numWallets', numWallets.toString())
      .set('eventsPerWallet', eventsPerWallet.toString());
    
    console.log(`📤 [API] seedDatabase: ${numWallets} wallets, ${eventsPerWallet} events chacun`);
    
    return this.http.post<any>(`${this.BASE_URL}/seed`, null, { params })
      .pipe(
        timeout(this.SEED_TIMEOUT),
        tap(response => console.log(`✅ [API] Base de données peuplée avec succès`)),
        catchError(this.handleError)
      );
  }

  /**
   * Réinitialiser la base de données
   * DELETE /api/wallets/seed
   */
  resetDatabase(): Observable<void> {
    console.log(`📤 [API] resetDatabase`);
    
    return this.http.delete<void>(`${this.BASE_URL}/seed`)
      .pipe(
        timeout(this.TIMEOUT),
        tap(() => console.log(`✅ [API] Base de données réinitialisée`)),
        catchError(this.handleError)
      );
  }

  // ==========================================
  // UTILITY METHODS
  // ==========================================
  
  /**
   * Formater un numéro de téléphone
   */
  private formatPhoneNumber(phone: string): string {
    if (!phone) return phone;
    
    // Enlever les espaces et caractères spéciaux
    let formatted = phone.trim().replace(/[\s\-\(\)]/g, '');
    
    // Si le numéro commence par 0 (ex: 0770000001), remplacer par +221
    if (formatted.startsWith('0')) {
      formatted = `+221${formatted.substring(1)}`;
    }
    // Si le numéro commence par 77, 78, 76, etc. (sans indicatif)
    else if (formatted.match(/^[0-9]{9}$/)) {
      formatted = `+221${formatted}`;
    }
    // Si le numéro a l'indicatif 221 sans le +
    else if (formatted.startsWith('221')) {
      formatted = `+${formatted}`;
    }
    // Si le numéro n'a pas de +
    else if (!formatted.startsWith('+')) {
      formatted = `+221${formatted}`;
    }
    
    return formatted;
  }

  /**
   * Valider un numéro de téléphone
   */
  isValidPhoneNumber(phone: string): boolean {
    const formatted = this.formatPhoneNumber(phone);
    return /^\+221[0-9]{9}$/.test(formatted);
  }

  /**
   * Gestion des erreurs
   */
  private handleError(error: any): Observable<never> {
    console.group('❌ [API] Erreur');
    console.error('Détails:', error);
    
    let errorMessage = 'Une erreur est survenue';
    let errorCode = '';
    
    if (error.error instanceof ErrorEvent) {
      // Erreur côté client
      errorMessage = `Erreur réseau: ${error.error.message}`;
      console.error('Type: Erreur réseau');
    } else if (error.error?.message) {
      // Erreur avec message
      errorMessage = error.error.message;
      errorCode = error.error.code || '';
      console.error('Type: Erreur serveur avec message');
    } else if (typeof error.error === 'string') {
      // Erreur sous forme de texte
      errorMessage = error.error;
      console.error('Type: Erreur texte');
    } else if (error.status) {
      // Erreur HTTP
      console.error('Type: Erreur HTTP');
      
      switch (error.status) {
        case 0:
          errorMessage = 'Impossible de se connecter au serveur. Vérifiez que le backend est en cours d\'exécution.';
          break;
        case 400:
          errorMessage = error.error?.message || 'Requête invalide (400)';
          break;
        case 401:
          errorMessage = 'Session expirée. Veuillez vous reconnecter.';
          break;
        case 403:
          errorMessage = 'Accès interdit. Vous n\'avez pas les droits nécessaires.';
          break;
        case 404:
          errorMessage = 'Ressource non trouvée (404)';
          break;
        case 409:
          errorMessage = 'Conflit: Cette ressource existe déjà.';
          break;
        case 422:
          errorMessage = error.error?.message || 'Données invalides (422)';
          break;
        case 500:
          errorMessage = 'Erreur interne du serveur (500)';
          break;
        case 503:
          errorMessage = 'Service indisponible (503)';
          break;
        default:
          errorMessage = error.error?.message || `Erreur ${error.status}: ${error.statusText}`;
      }
    } else if (error.message) {
      errorMessage = error.message;
      console.error('Type: Erreur générique');
    }
    
    // ✅ Log détaillé
    console.error('Message final:', errorMessage);
    console.error('Code:', errorCode);
    console.error('Status:', error.status);
    console.error('URL:', error.url);
    console.groupEnd();
    
    return throwError(() => new Error(errorMessage));
  }
}

// ==========================================
// EXPORT DES TYPES
// ==========================================

export type TransactionType = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER' | 'PAYMENT';
export type PaymentMethod = 'CREDIT_CARD' | 'WALLET_TARGET';
export type InvoiceStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELLED';