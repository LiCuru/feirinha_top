# Network Policy Configuration for API Security

## Overview
This document explains how to restrict API access to only accept requests from the frontend using Kubernetes Network Policies and other security measures.

---

## ✅ Option 1: Kubernetes Network Policies (RECOMMENDED)

Network Policies act as a firewall at the Kubernetes level, controlling which pods can communicate with each other.

### Prerequisites
- Kubernetes cluster with Network Policy support (most cloud providers support this)
- CNI plugin that supports Network Policies (Calico, Cilium, Weave Net, etc.)

### Implementation

**Step 1: Create Network Policy**

```yaml
# k8s/network-policy-api.yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: api-network-policy
  namespace: ecde
spec:
  podSelector:
    matchLabels:
      app: ecde-api
  policyTypes:
  - Ingress
  ingress:
  # Allow traffic from frontend pods
  - from:
    - podSelector:
        matchLabels:
          app: ecde-frontend
    ports:
    - protocol: TCP
      port: 3000
  
  # Allow traffic from ingress controller (if using one)
  - from:
    - namespaceSelector:
        matchLabels:
          name: ingress-nginx
    ports:
    - protocol: TCP
      port: 3000
  
  # Allow health checks from Kubernetes
  - from:
    - podSelector: {}
    ports:
    - protocol: TCP
      port: 3000
```

**Step 2: Label Your Pods**

Make sure your deployments have the correct labels:

```yaml
# k8s/api-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ecde-api
  namespace: ecde
spec:
  replicas: 3
  selector:
    matchLabels:
      app: ecde-api
  template:
    metadata:
      labels:
        app: ecde-api
        tier: backend
    spec:
      containers:
      - name: api
        image: your-registry/ecde-api:latest
        ports:
        - containerPort: 3000
---
# k8s/frontend-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ecde-frontend
  namespace: ecde
spec:
  replicas: 3
  selector:
    matchLabels:
      app: ecde-frontend
  template:
    metadata:
      labels:
        app: ecde-frontend
        tier: frontend
    spec:
      containers:
      - name: frontend
        image: your-registry/ecde-frontend:latest
        ports:
        - containerPort: 80
```

**Step 3: Apply Network Policy**

```bash
kubectl apply -f k8s/network-policy-api.yaml
```

**Verification:**

```bash
# Check if network policy is applied
kubectl get networkpolicy -n ecde

# Describe the policy
kubectl describe networkpolicy api-network-policy -n ecde
```

---

## ✅ Option 2: CORS Configuration (Application Level)

Configure CORS in your API to only accept requests from your frontend domain.

### Implementation in Express.js

**Update your API's CORS configuration:**

```typescript
// src/index.ts
import cors from 'cors';

// Development: Allow localhost
const devOrigins = [
  'http://localhost:5173',     // Vite dev server
  'http://localhost:3000',     // Alternative port
  'http://127.0.0.1:5173',
];

// Production: Your actual frontend domains
const prodOrigins = [
  'https://feirinhadaesquina.com.br',
  'https://www.feirinhadaesquina.com.br',
  'https://app.feirinhadaesquina.com.br',
];

// Combine based on environment
const allowedOrigins = process.env.NODE_ENV === 'production' 
  ? prodOrigins 
  : [...devOrigins, ...prodOrigins];

const corsOptions = {
  origin: (origin: string | undefined, callback: Function) => {
    // Allow requests with no origin (mobile apps, Postman, server-to-server)
    if (!origin) {
      return callback(null, true);
    }
    
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked request from origin: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,                    // Allow cookies
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['X-Total-Count'],    // If you use pagination headers
  maxAge: 86400                         // Cache preflight for 24 hours
};

app.use(cors(corsOptions));
```

**Environment Variables:**

```bash
# .env
NODE_ENV=production
FRONTEND_BASE_URL=https://feirinhadaesquina.com.br
```

---

## ✅ Option 3: API Gateway / Ingress with Authentication

Use Kubernetes Ingress with authentication to control access.

### Implementation with NGINX Ingress

```yaml
# k8s/ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ecde-ingress
  namespace: ecde
  annotations:
    # Enable CORS at ingress level
    nginx.ingress.kubernetes.io/enable-cors: "true"
    nginx.ingress.kubernetes.io/cors-allow-origin: "https://feirinhadaesquina.com.br"
    nginx.ingress.kubernetes.io/cors-allow-credentials: "true"
    
    # Rate limiting
    nginx.ingress.kubernetes.io/limit-rps: "100"
    
    # IP whitelist (if frontend has static IPs)
    # nginx.ingress.kubernetes.io/whitelist-source-range: "10.0.0.0/8,192.168.0.0/16"
    
    # SSL redirect
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    
    # Certificate manager for HTTPS
    cert-manager.io/cluster-issuer: "letsencrypt-prod"
spec:
  ingressClassName: nginx
  tls:
  - hosts:
    - api.feirinhadaesquina.com.br
    secretName: api-tls-secret
  rules:
  - host: api.feirinhadaesquina.com.br
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: ecde-api-service
            port:
              number: 3000
```

---

## ✅ Option 4: Service Mesh (Advanced)

Use a service mesh like Istio or Linkerd for advanced traffic management.

### Istio Example

```yaml
# k8s/istio-authorization-policy.yaml
apiVersion: security.istio.io/v1beta1
kind: AuthorizationPolicy
metadata:
  name: api-access-policy
  namespace: ecde
spec:
  selector:
    matchLabels:
      app: ecde-api
  action: ALLOW
  rules:
  # Allow from frontend
  - from:
    - source:
        principals: ["cluster.local/ns/ecde/sa/frontend-service-account"]
    to:
    - operation:
        methods: ["GET", "POST", "PUT", "DELETE"]
  
  # Allow health checks
  - to:
    - operation:
        paths: ["/health", "/readiness"]
```

---

## ✅ Option 5: API Key / Secret Header

Implement a shared secret between frontend and API.

### Backend Implementation

```typescript
// src/middleware/apiKeyAuth.ts
import { Request, Response, NextFunction } from 'express';

export const validateApiKey = (req: Request, res: Response, next: NextFunction) => {
  const apiKey = req.headers['x-api-key'];
  const validApiKey = process.env.FRONTEND_API_KEY;
  
  if (!validApiKey) {
    console.error('FRONTEND_API_KEY not configured!');
    return res.status(500).json({ error: 'Server configuration error' });
  }
  
  if (!apiKey) {
    return res.status(401).json({ error: 'API key required' });
  }
  
  if (apiKey !== validApiKey) {
    console.warn(`Invalid API key attempt: ${apiKey}`);
    return res.status(403).json({ error: 'Invalid API key' });
  }
  
  next();
};

// Apply to all routes
app.use('/api', validateApiKey);
```

### Frontend Implementation

```typescript
// frontend/src/environment/environment.ts
export const environment = {
  apiUrl: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  apiKey: import.meta.env.VITE_API_KEY || '',
};

// frontend/src/utils/api.ts
import axios from 'axios';
import { environment } from '../environment/environment';

const api = axios.create({
  baseURL: environment.apiUrl,
  headers: {
    'X-API-Key': environment.apiKey,
  },
  withCredentials: true,
});

export default api;
```

### Kubernetes Secret

```yaml
# k8s/api-secrets.yaml
apiVersion: v1
kind: Secret
metadata:
  name: api-secrets
  namespace: ecde
type: Opaque
stringData:
  frontend-api-key: "your-super-secret-key-here-use-strong-random-string"
---
# Reference in deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ecde-api
spec:
  template:
    spec:
      containers:
      - name: api
        env:
        - name: FRONTEND_API_KEY
          valueFrom:
            secretKeyRef:
              name: api-secrets
              key: frontend-api-key
```

```bash
# Generate secure random key
openssl rand -base64 32
```

---

## 🎯 Recommended Implementation Strategy

**For Production, use a combination:**

### Phase 1: Immediate (Application Level)
1. ✅ **CORS Configuration** - Easy to implement, works immediately
2. ✅ **API Key Header** - Add extra layer of security

### Phase 2: Kubernetes Level (Infrastructure)
3. ✅ **Network Policies** - Restrict pod-to-pod communication
4. ✅ **Ingress CORS** - Enforce at ingress level

### Phase 3: Advanced (Optional)
5. ⚙️ **Service Mesh** - If you need advanced observability

---

## 📋 Complete Implementation Example

Here's a complete setup combining the best practices:

### 1. Update API CORS (src/index.ts)

```typescript
import cors from 'cors';
import { validateApiKey } from './middleware/apiKeyAuth';

// CORS configuration
const corsOptions = {
  origin: (origin: string | undefined, callback: Function) => {
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [];
    
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
};

app.use(cors(corsOptions));

// API key validation (skip for health checks)
app.use((req, res, next) => {
  if (req.path === '/health' || req.path === '/readiness') {
    return next();
  }
  validateApiKey(req, res, next);
});
```

### 2. Create Kubernetes Resources

**ConfigMap for environment:**
```yaml
# k8s/api-configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: api-config
  namespace: ecde
data:
  NODE_ENV: "production"
  ALLOWED_ORIGINS: "https://feirinhadaesquina.com.br,https://www.feirinhadaesquina.com.br"
  FRONTEND_BASE_URL: "https://feirinhadaesquina.com.br"
```

**Secret for API key:**
```yaml
# k8s/api-secrets.yaml
apiVersion: v1
kind: Secret
metadata:
  name: api-secrets
  namespace: ecde
type: Opaque
stringData:
  frontend-api-key: "CHANGE_ME_TO_RANDOM_STRING"
  database-password: "your-db-password"
```

**Network Policy:**
```yaml
# k8s/network-policy.yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: api-network-policy
  namespace: ecde
spec:
  podSelector:
    matchLabels:
      app: ecde-api
  policyTypes:
  - Ingress
  - Egress
  ingress:
  - from:
    - podSelector:
        matchLabels:
          app: ecde-frontend
    - namespaceSelector:
        matchLabels:
          name: ingress-nginx
    ports:
    - protocol: TCP
      port: 3000
  egress:
  - to:
    - podSelector:
        matchLabels:
          app: postgres
    ports:
    - protocol: TCP
      port: 5432
  - to:
    - namespaceSelector: {}
    ports:
    - protocol: TCP
      port: 53
    - protocol: UDP
      port: 53
```

**Deployment with secrets:**
```yaml
# k8s/api-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ecde-api
  namespace: ecde
spec:
  replicas: 3
  selector:
    matchLabels:
      app: ecde-api
  template:
    metadata:
      labels:
        app: ecde-api
    spec:
      containers:
      - name: api
        image: your-registry/ecde-api:latest
        ports:
        - containerPort: 3000
        envFrom:
        - configMapRef:
            name: api-config
        env:
        - name: FRONTEND_API_KEY
          valueFrom:
            secretKeyRef:
              name: api-secrets
              key: frontend-api-key
        - name: DATABASE_PASSWORD
          valueFrom:
            secretKeyRef:
              name: api-secrets
              key: database-password
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /readiness
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
```

### 3. Deploy Everything

```bash
# Create namespace
kubectl create namespace ecde

# Apply configurations
kubectl apply -f k8s/api-configmap.yaml
kubectl apply -f k8s/api-secrets.yaml
kubectl apply -f k8s/api-deployment.yaml
kubectl apply -f k8s/network-policy.yaml

# Verify
kubectl get all -n ecde
kubectl get networkpolicy -n ecde
```

---

## 🧪 Testing

### Test Network Policy

```bash
# From within frontend pod (should work)
kubectl exec -it -n ecde <frontend-pod> -- curl http://ecde-api-service:3000/health

# From another pod (should fail)
kubectl run -it --rm debug --image=curlimages/curl --restart=Never -n ecde -- curl http://ecde-api-service:3000/health
```

### Test CORS

```bash
# Should be blocked
curl -H "Origin: https://malicious-site.com" \
     -H "Access-Control-Request-Method: POST" \
     -H "Access-Control-Request-Headers: X-Requested-With" \
     -X OPTIONS \
     https://api.feirinhadaesquina.com.br/posts

# Should work
curl -H "Origin: https://feirinhadaesquina.com.br" \
     -H "Access-Control-Request-Method: POST" \
     -H "Access-Control-Request-Headers: X-Requested-With" \
     -X OPTIONS \
     https://api.feirinhadaesquina.com.br/posts
```

### Test API Key

```bash
# Without API key (should fail)
curl https://api.feirinhadaesquina.com.br/posts

# With API key (should work)
curl -H "X-API-Key: your-api-key" \
     https://api.feirinhadaesquina.com.br/posts
```

---

## 📊 Security Comparison

| Method | Security Level | Complexity | Performance Impact | Kubernetes Native |
|--------|---------------|------------|-------------------|-------------------|
| Network Policies | ⭐⭐⭐⭐⭐ | Medium | None | ✅ Yes |
| CORS | ⭐⭐⭐ | Low | None | ❌ No |
| API Key | ⭐⭐⭐⭐ | Low | Minimal | ❌ No |
| Ingress Auth | ⭐⭐⭐⭐ | Medium | Minimal | ✅ Yes |
| Service Mesh | ⭐⭐⭐⭐⭐ | High | Low | ✅ Yes |

---

## ⚠️ Important Security Notes

1. **CORS alone is NOT enough** - Can be bypassed by attackers
2. **Always use HTTPS** in production
3. **Rotate API keys regularly**
4. **Monitor failed authentication attempts**
5. **Use multiple layers** (defense in depth)
6. **Keep secrets in Kubernetes Secrets**, never in code
7. **Use rate limiting** to prevent abuse

---

## 🚀 Deployment Checklist

- [ ] CORS configured with production domains
- [ ] API key authentication implemented
- [ ] Network policies created and applied
- [ ] Secrets created in Kubernetes
- [ ] Ingress configured with TLS
- [ ] Rate limiting enabled
- [ ] Monitoring/logging configured
- [ ] Health checks working
- [ ] Frontend updated with API key
- [ ] Tested from frontend (should work)
- [ ] Tested from external source (should fail)

---

## 📝 Next Steps

1. **Immediate:** Implement CORS + API Key (application level)
2. **Short-term:** Deploy Network Policies (Kubernetes level)
3. **Long-term:** Consider Service Mesh if scaling (advanced)

---

**Last Updated:** October 2024  
**Status:** ✅ Production Ready  
**Security Level:** High (when all layers implemented)
