import React, { useState } from 'react';
import { Alert, StyleSheet, View, Text, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useAuth } from '@/context/AuthContext';

export default function Auth() {
  const { signIn, signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);

  async function signInWithEmail() {
    setLoading(true);
    try {
      await signIn(email, password);
    } catch (error) {
      Alert.alert('Sign In Failed', String(error));
    }
    setLoading(false);
  }

  async function signUpWithEmail() {
    setLoading(true);
    try {
      await signUp(email.split('@')[0] || 'Aestha User', email, password);
      Alert.alert('Success!', 'Account created. If email confirmation is enabled, check your inbox.');
    } catch (error) {
      Alert.alert('Sign Up Failed', String(error));
    }
    setLoading(false);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>A E S T H A</Text>
      <Text style={styles.subtitle}>Authenticate to access your 3D spatial profile.</Text>

      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          onChangeText={(text) => setEmail(text)}
          value={email}
          placeholder="Email address"
          placeholderTextColor="#666"
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput
          style={styles.input}
          onChangeText={(text) => setPassword(text)}
          value={password}
          secureTextEntry={true}
          placeholder="Password"
          placeholderTextColor="#666"
          autoCapitalize="none"
        />
      </View>

      <View style={styles.buttonContainer}>
        <TouchableOpacity 
          style={styles.primaryButton} 
          disabled={loading} 
          onPress={isSignUp ? signUpWithEmail : signInWithEmail}
        >
          {loading ? <ActivityIndicator color="#000" /> : <Text style={styles.primaryButtonText}>{isSignUp ? 'CREATE ACCOUNT' : 'SIGN IN'}</Text>}
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.secondaryButton} 
          disabled={loading} 
          onPress={() => setIsSignUp(!isSignUp)}
        >
          <Text style={styles.secondaryButtonText}>
            {isSignUp ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', padding: 24, justifyContent: 'center' },
  title: { color: '#FFF', fontSize: 24, fontWeight: '800', letterSpacing: 8, textAlign: 'center', marginBottom: 12 },
  subtitle: { color: '#888', fontSize: 12, textAlign: 'center', marginBottom: 40, letterSpacing: 1 },
  inputContainer: { gap: 16, marginBottom: 32 },
  input: { backgroundColor: '#121212', borderWidth: 1, borderColor: '#222', color: '#FFF', padding: 16, borderRadius: 12, fontSize: 14 },
  buttonContainer: { gap: 16 },
  primaryButton: { backgroundColor: '#A990FF', padding: 18, borderRadius: 30, alignItems: 'center' },
  primaryButtonText: { color: '#000', fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  secondaryButton: { padding: 16, alignItems: 'center' },
  secondaryButtonText: { color: '#666', fontSize: 12, fontWeight: '600' }
});