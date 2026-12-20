import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { SEED_MARKET_RATES, SEED_PRODUCTS } from '../data/seedData';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { MarketRate, Product, SiteSettings } from '../types/domain';

interface DataContextValue {
  products: Product[];
  marketRates: MarketRate[];
  siteSettings: SiteSettings;
  dataLoading: boolean;
  usingSampleProducts: boolean;
  usingSampleRates: boolean;
  refreshPublicData: () => Promise<void>;
  seedBaselineCatalog: (uid: string) => Promise<void>;
  findLatestRateForCommodity: (commodityName: string) => MarketRate | undefined;
}

const DEFAULT_SETTINGS: SiteSettings = {
  id: 'siteInfo',
  headline: 'Adarsh Traders',
  subheadline: 'Your Trusted Partner in Agricultural Commodity Trading.',
  announcementBanner: '',
  businessHours: 'Mon – Sat · 8:30 AM – 7:30 PM IST',
};

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS as Product[]);
  const [marketRates, setMarketRates] = useState<MarketRate[]>(SEED_MARKET_RATES as MarketRate[]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [dataLoading, setDataLoading] = useState(true);
  const [usingSampleProducts, setUsingSampleProducts] = useState(true);
  const [usingSampleRates, setUsingSampleRates] = useState(true);

  const refreshPublicData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [prodSnap, rateSnap, settingsSnap] = await Promise.all([
        getDocs(query(collection(db, 'products'), limit(50))),
        getDocs(query(collection(db, 'marketRates'), limit(60))),
        getDoc(doc(db, 'settings', 'siteInfo')),
      ]);

      if (!prodSnap.empty) {
        setProducts(prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
        setUsingSampleProducts(false);
      } else {
        setProducts(SEED_PRODUCTS as Product[]);
        setUsingSampleProducts(true);
      }

      if (!rateSnap.empty) {
        setMarketRates(
          rateSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarketRate, 'id'>) }))
        );
        setUsingSampleRates(false);
      } else {
        setMarketRates(SEED_MARKET_RATES as MarketRate[]);
        setUsingSampleRates(true);
      }

      if (settingsSnap.exists()) {
        setSiteSettings({
          id: settingsSnap.id,
          ...(settingsSnap.data() as Omit<SiteSettings, 'id'>),
        });
      }
    } catch (error) {
      console.warn('Public catalog read fell back to reference sample data:', error);
      setProducts(SEED_PRODUCTS as Product[]);
      setMarketRates(SEED_MARKET_RATES as MarketRate[]);
      setUsingSampleProducts(true);
      setUsingSampleRates(true);
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicData();
  }, [refreshPublicData]);

  const seedBaselineCatalog = useCallback(
    async (uid: string) => {
      try {
        const batch = writeBatch(db);
        for (const p of SEED_PRODUCTS) {
          batch.set(doc(db, 'products', p.id), {
            ...p,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        for (const r of SEED_MARKET_RATES) {
          batch.set(doc(db, 'marketRates', r.id), {
            ...r,
            updatedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'settings', 'siteInfo'), {
          ...DEFAULT_SETTINGS,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        await refreshPublicData();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'products/marketRates');
      }
    },
    [refreshPublicData]
  );

  const findLatestRateForCommodity = useCallback(
    (commodityName: string): MarketRate | undefined => {
      const target = commodityName.toLowerCase();
      return (
        marketRates.find((r) => r.commodity.toLowerCase() === target) ||
        marketRates.find(
          (r) =>
            r.commodity.toLowerCase().includes(target.split('/')[0].trim()) ||
            target.includes(r.commodity.toLowerCase().split('/')[0].trim())
        )
      );
    },
    [marketRates]
  );

  return (
    <DataContext.Provider
      value={{
        products,
        marketRates,
        siteSettings,
        dataLoading,
        usingSampleProducts,
        usingSampleRates,
        refreshPublicData,
        seedBaselineCatalog,
        findLatestRateForCommodity,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
