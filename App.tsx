import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Text } from 'react-native';
import { createNavigationContainerRef, DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { Ionicons } from '@expo/vector-icons';
import { createServices, session, type Services } from './src/platform/services';
import { AppContext, type Routes } from './src/ui/app-context.ts';
import { Button, Muted, Screen, type IconName } from './src/ui/components.tsx';
import { Logo } from './src/ui/Logo.tsx';
import { C } from './src/ui/theme.ts';
import { AuthScreen } from './src/screens/Auth.tsx';
import { HomeScreen } from './src/screens/Home.tsx';
import { ContactsScreen } from './src/screens/Contacts.tsx';
import { AddContactScreen } from './src/screens/AddContact.tsx';
import { GroupFormScreen, GroupScreen, GroupsScreen } from './src/screens/Groups.tsx';
import { MessagesScreen } from './src/screens/Messages.tsx';
import { IncomingBanner } from './src/ui/IncomingBanner.tsx';
import { ThreadScreen } from './src/screens/Thread.tsx';
import { DeleteAccountScreen, EditProfileScreen, PasswordScreen, ProfileScreen } from './src/screens/Profile.tsx';
import { TalkScreen } from './src/screens/Talk.tsx';
import type { User } from './src/core/types.ts';

SplashScreen.preventAutoHideAsync();
const Stack = createNativeStackNavigator<Routes>();
const Tab = createBottomTabNavigator();
const navigation = createNavigationContainerRef<Routes>();
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: C.turquoise, background: C.night, card: C.night, border: C.line } };

const TABS: [string, IconName, () => React.JSX.Element][] = [
  ['Accueil', 'home', HomeScreen], ['Contacts', 'people', ContactsScreen], ['Groupes', 'people-circle', GroupsScreen],
  ['Messages', 'chatbubbles', MessagesScreen], ['Profil', 'person', ProfileScreen],
];
function Tabs() {
  return (
    <Tab.Navigator screenOptions={{ tabBarActiveTintColor: C.turquoise, tabBarInactiveTintColor: C.gray, tabBarStyle: Platform.OS === 'web' ? { height: 60 } : undefined }}>
      {TABS.map(([name, icon, component]) => (
        <Tab.Screen key={name} name={name} component={component}
          options={{ tabBarIcon: ({ color, size }) => <Ionicons name={icon} color={color} size={size} /> }} />
      ))}
    </Tab.Navigator>
  );
}

function Splash({ onDone }: { onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    SplashScreen.hideAsync();
    Animated.sequence([
      Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 4 }),
      Animated.delay(600),
    ]).start(onDone);
  }, []);
  return (
    <Animated.View style={{ flex: 1, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center', gap: 16,
      opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
      <Logo size={160} />
      <Text style={{ color: C.text, fontSize: 36, fontWeight: '900', letterSpacing: 4 }}>TALKZY</Text>
      <Text style={{ color: C.turquoise }}>Ta voix. Tes amis. En direct.</Text>
    </Animated.View>
  );
}

export default function App() {
  const [services, setServices] = useState<Services | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [failed, setFailed] = useState(false);
  const [splash, setSplash] = useState(true);

  const start = async () => {
    setFailed(false);
    try {
      const s = await createServices();
      const id = await session.load();
      if (id) setUser(await s.auth.getUser(id));
      setServices(s);
    } catch (e) { console.error(e); setFailed(true); }
  };
  useEffect(() => { start(); }, []);

  if (splash) return <Splash onDone={() => setSplash(false)} />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {failed ? <Screen><Muted>Impossible d’ouvrir la base de données.</Muted><Button title="Réessayer" onPress={start} /></Screen>
        : !services ? <Screen><Muted>Chargement…</Muted></Screen>
        : !user ? <AuthScreen services={services} onSignedIn={async (u) => { await session.save(u.id); setUser(u); }} />
        : (
          <AppContext.Provider value={{ ...services, user, setUser, logout: async () => { await session.clear(); setUser(null); } }}>
            <IncomingBanner onOpen={(target) => navigation.isReady() && navigation.navigate('Thread', { target })} />
            <NavigationContainer ref={navigation} theme={theme}>
              <Stack.Navigator>
                <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false, title: 'Retour' }} />
                <Stack.Screen name="AddContact" component={AddContactScreen} options={{ title: 'Ajouter un contact' }} />
                <Stack.Screen name="GroupForm" component={GroupFormScreen} options={{ title: 'Groupe' }} />
                <Stack.Screen name="Group" component={GroupScreen} options={{ title: 'Espace du groupe' }} />
                <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: 'Mon profil' }} />
                <Stack.Screen name="Password" component={PasswordScreen} options={{ title: 'Mot de passe' }} />
                <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: 'Supprimer le compte' }} />
                <Stack.Screen name="Thread" component={ThreadScreen} options={({ route }) => ({ title: route.params.target.name })} />
                <Stack.Screen name="Talk" component={TalkScreen} options={{ title: 'Talkie-walkie' }} />
              </Stack.Navigator>
            </NavigationContainer>
          </AppContext.Provider>
        )}
    </SafeAreaProvider>
  );
}
