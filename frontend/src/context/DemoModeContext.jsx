import { createContext, useContext, useState } from 'react';

const SAMPLE_LISTINGS = [
  {
    listingId: 'demo_1',
    foodName: 'Vegetable Biryani',
    foodType: 'VEG',
    servings: 50,
    pickupLocation: 'Sample Location - Demo Mode',
    safeCollectionDeadline: '2026-12-20T23:59:59+05:30',
    storageInformation: 'Refrigerate',
    status: 'AVAILABLE',
    claimedBy: null,
    donorName: 'Demo Donor',
    description: 'Sample vegetarian biryani from wedding surplus',
    safetyStatus: {
      visualInspection: true,
      temperatureCheck: true,
      packagingCheck: true,
      isVerified: true,
    },
  },
  {
    listingId: 'demo_2',
    foodName: 'Chicken Curry',
    foodType: 'NON_VEG',
    servings: 30,
    pickupLocation: 'Kolkata Street Food - Demo',
    safeCollectionDeadline: '2026-12-21T02:00:00+05:30',
    storageInformation: 'Keep refrigerated',
    status: 'AVAILABLE',
    claimedBy: null,
    donorName: 'Demo Donor 2',
    description: 'Sample chicken curry from event surplus',
    safetyStatus: {
      visualInspection: true,
      temperatureCheck: true,
      packagingCheck: true,
      isVerified: true,
    },
  },
];

const SAMPLE_USERS = [
  {
    userId: 'demo_user_1',
    fullName: 'Demo Donor',
    email: 'demo@shaadi-surplus.example',
    role: 'DONOR',
    isVerified: true,
  },
  {
    userId: 'demo_user_2',
    fullName: 'Demo Volunteer',
    email: 'volunteer@shaadi-surplus.example',
    role: 'VOLUNTEER',
    isVerified: true,
  },
  {
    userId: 'demo_user_3',
    fullName: 'Demo Receiver',
    email: 'receiver@shaadi-surplus.example',
    role: 'RECEIVER',
    isVerified: true,
  },
];

const DemoModeContext = createContext({
  isDemoMode: false,
  setIsDemoMode: () => {},
  sampleListings: [],
  sampleUsers: [],
  isInitialized: true,
});

export const DemoModeProvider = ({ children }) => {
  const [isDemoMode, setIsDemoMode] = useState(Boolean(import.meta.env.DEV));

  const value = {
    isDemoMode,
    setIsDemoMode,
    sampleListings: isDemoMode ? SAMPLE_LISTINGS : [],
    sampleUsers: isDemoMode ? SAMPLE_USERS : [],
    isInitialized: true,
  };

  return (
    <DemoModeContext.Provider value={value}>
      {children}
    </DemoModeContext.Provider>
  );
};

export const useDemoMode = () => useContext(DemoModeContext);
export const useDemoModeHook = useDemoMode;
export const demoModeContextName = 'DemoModeContext';

export { DemoModeContext, SAMPLE_LISTINGS, SAMPLE_USERS };
