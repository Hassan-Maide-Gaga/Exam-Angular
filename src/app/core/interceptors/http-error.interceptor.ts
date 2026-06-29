import { HttpInterceptorFn, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, tap } from 'rxjs/operators';
import { throwError } from 'rxjs';
import { ToastService } from '../../shared/toast/toast.service';

export const httpErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const toastService = inject(ToastService);

  return next(req).pipe(
    // ✅ Log des réponses réussies pour déboguer
    tap((event) => {
      if (event instanceof HttpResponse) {
        console.log(`✅ [${req.method}] ${req.url} -> Status: ${event.status}`);
        
        // ✅ Vérifier si la réponse contient une erreur (cas 200 avec erreur)
        if (event.body && typeof event.body === 'object' && 'error' in (event.body as any)) {
          const body = event.body as any;
          console.warn('⚠️ Réponse 200 avec erreur:', event.body);
          toastService.showError(body['error'] || 'Erreur dans la réponse');
        }
      }
    }),
    catchError((error: any) => {
      console.group(`🚨 Erreur: ${req.method} ${req.url}`);
      
      let errorMsg = 'Une erreur est survenue';
      let shouldShowToast = true;

      // ✅ Cas 1: Erreur HTTP standard
      if (error instanceof HttpErrorResponse) {
        console.log('Status:', error.status);
        console.log('Body:', error.error);

        // ✅ Ne pas afficher les 404 comme des erreurs critiques
        if (error.status === 404) {
          shouldShowToast = false;
          errorMsg = `Ressource non trouvée: ${req.url}`;
          console.warn('⚠️ 404:', errorMsg);
        }
        // ✅ Erreur 200 avec message d'erreur
        else if (error.status === 200) {
          errorMsg = error.error?.message || error.error || 'Erreur dans la réponse';
        }
        // ✅ Erreur réseau
        else if (error.error instanceof ErrorEvent) {
          errorMsg = `Erreur réseau: ${error.error.message}`;
        }
        // ✅ Erreur avec message
        else if (error.error?.message) {
          errorMsg = error.error.message;
        }
        // ✅ Erreur texte
        else if (typeof error.error === 'string') {
          errorMsg = error.error;
        }
        // ✅ Erreur standard
        else {
          errorMsg = `Erreur ${error.status}: ${error.statusText}`;
        }
      } else if (error.message) {
        // ✅ Cas 2: Erreur JavaScript
        errorMsg = error.message;
      }

      console.log('Message final:', errorMsg);
      console.groupEnd();

      // ✅ Afficher le toast seulement si nécessaire
      if (shouldShowToast && errorMsg && errorMsg !== 'Ressource non trouvée') {
        toastService.showError(errorMsg);
      }

      return throwError(() => new Error(errorMsg));
    })
  );
};