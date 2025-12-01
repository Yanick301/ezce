
'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TranslatedText } from '@/components/TranslatedText';
import {
  useCollection,
  useFirestore,
  useMemoFirebase,
  errorEmitter,
  FirestorePermissionError,
} from '@/firebase';
import {
  collection,
  query,
  orderBy,
  where,
  doc,
  updateDoc,
} from 'firebase/firestore';
import { Loader2, CheckCircle, Ban, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { fr, de, enUS } from 'date-fns/locale';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';

type Order = {
  id: string;
  shippingInfo: { name: string; email: string };
  items: { name: string; name_fr: string; name_en: string, quantity: number; price: number }[];
  totalAmount: number;
  orderDate: any;
  paymentStatus: 'pending' | 'processing' | 'completed' | 'rejected';
  receiptImageUrl?: string;
};

const getSafeDate = (order: any): Date => {
  if (!order || !order.orderDate) {
    return new Date();
  }
  if (order.orderDate && typeof order.orderDate.toDate === 'function') {
    return order.orderDate.toDate();
  }
  return new Date(order.orderDate);
};

function OrderCard({ order, locale, onUpdate }: { order: Order; locale: Locale, onUpdate: (id: string, status: 'completed' | 'rejected') => Promise<void> }) {

  const [isProcessing, setIsProcessing] = useState(false);

  const handleUpdate = async (status: 'completed' | 'rejected') => {
    setIsProcessing(true);
    await onUpdate(order.id, status);
    // Setting processing to false is handled by the parent component's re-render
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg">
              Commande de {order.shippingInfo.name}
            </CardTitle>
            <CardDescription>
              {order.shippingInfo.email} - {format(getSafeDate(order), 'PPP p', { locale })}
            </CardDescription>
          </div>
           <p className="font-bold text-lg">€{order.totalAmount.toFixed(2)}</p>
        </div>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
         <div className="space-y-4">
            <h4 className="font-semibold text-sm">Articles</h4>
            <ul className="space-y-2 text-sm">
                {order.items.map((item, index) => (
                    <li key={index} className="flex justify-between">
                        <span>{item.quantity}x <TranslatedText fr={item.name_fr} en={item.name_en}>{item.name}</TranslatedText></span>
                        <span className="font-medium">€{(item.price * item.quantity).toFixed(2)}</span>
                    </li>
                ))}
            </ul>
         </div>
         <div className="space-y-2">
            <h4 className="font-semibold text-sm">Reçu de paiement</h4>
            {order.receiptImageUrl ? (
                <a href={order.receiptImageUrl} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border hover:opacity-80 transition-opacity">
                    <img src={order.receiptImageUrl} alt={`Reçu pour la commande ${order.id}`} className="h-auto w-full object-contain max-h-64 bg-muted" />
                </a>
            ): (
                <div className="flex items-center justify-center h-full rounded-md border border-dashed bg-muted/50 p-4 text-center text-sm text-muted-foreground">
                    Aucun reçu fourni
                </div>
            )}
         </div>
      </CardContent>
      {order.paymentStatus === 'processing' && (
        <CardFooter className="flex justify-end gap-2 border-t pt-4">
            <Button variant="outline" size="sm" onClick={() => handleUpdate('rejected')} disabled={isProcessing}>
                {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="mr-2 h-4 w-4" />}
                Rejeter
            </Button>
            <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => handleUpdate('completed')} disabled={isProcessing}>
                 {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                Confirmer
            </Button>
        </CardFooter>
      )}
    </Card>
  );
}

export default function AdminDashboardPage() {
  const firestore = useFirestore();
  const { language } = useLanguage();
  const { toast } = useToast();
  const locale = language === 'fr' ? fr : language === 'en' ? enUS : de;

  const pendingQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'orders'),
      where('paymentStatus', '==', 'processing'),
      orderBy('orderDate', 'asc')
    );
  }, [firestore]);

  const processedQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'orders'),
      where('paymentStatus', 'in', ['completed', 'rejected']),
      orderBy('orderDate', 'desc')
    );
  }, [firestore]);

  const {
    data: pendingOrders,
    isLoading: pendingLoading,
    error: pendingError,
  } = useCollection<Order>(pendingQuery);
  const {
    data: processedOrders,
    isLoading: processedLoading,
    error: processedError,
  } = useCollection<Order>(processedQuery);

  const handleUpdateStatus = async (orderId: string, status: 'completed' | 'rejected') => {
    if (!firestore) return;
    const orderRef = doc(firestore, 'orders', orderId);
    const updateData = { paymentStatus: status };

    updateDoc(orderRef, updateData)
        .then(() => {
            toast({
                title: "Statut mis à jour",
                description: `La commande a été marquée comme ${status === 'completed' ? 'complétée' : 'rejetée'}.`,
            });
        })
        .catch(async (serverError) => {
            const permissionError = new FirestorePermissionError({
                path: orderRef.path,
                operation: 'update',
                requestResourceData: updateData
            });
            errorEmitter.emit('permission-error', permissionError);
        });
  };

  const renderOrderList = (
    orders: Order[] | null,
    isLoading: boolean,
    error: Error | null,
    emptyMessage: string
  ) => {
    if (isLoading) {
      return (
        <div className="flex justify-center items-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      );
    }
    if (error) {
      return (
         <div className="flex flex-col justify-center items-center h-64 rounded-lg border border-destructive bg-destructive/10 text-destructive p-8">
          <AlertTriangle className="h-8 w-8" />
          <p className="mt-4 font-semibold">Erreur de chargement des commandes</p>
          <p className="text-sm">{error.message}</p>
        </div>
      );
    }
    if (!orders || orders.length === 0) {
      return (
        <div className="text-center h-64 flex justify-center items-center rounded-lg border-2 border-dashed">
          <p className="text-muted-foreground">{emptyMessage}</p>
        </div>
      );
    }
    return (
      <div className="space-y-6">
        {orders.map((order) => (
          <OrderCard key={order.id} order={order} locale={locale} onUpdate={handleUpdateStatus} />
        ))}
      </div>
    );
  };

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="mb-8">
        <h1 className="font-headline text-4xl">Tableau de Bord Administrateur</h1>
        <p className="text-muted-foreground">Gestion des commandes clients.</p>
      </div>

      <Tabs defaultValue="pending">
        <TabsList className="mb-6">
          <TabsTrigger value="pending">
            Commandes en attente
            {pendingOrders && pendingOrders.length > 0 && (
                <Badge variant="destructive" className="ml-2">{pendingOrders.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="processed">Commandes traitées</TabsTrigger>
        </TabsList>
        <TabsContent value="pending">
          {renderOrderList(pendingOrders, pendingLoading, pendingError, "Aucune commande en attente de validation.")}
        </TabsContent>
        <TabsContent value="processed">
          {renderOrderList(processedOrders, processedLoading, processedError, "Aucune commande traitée récemment.")}
        </TabsContent>
      </Tabs>
    </div>
  );
}
