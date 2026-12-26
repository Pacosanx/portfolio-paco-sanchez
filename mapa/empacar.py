# Empaqueta una malla para pirana.js y spline-*.js; la desarma geometria(), en objetos.js. No pierde nada: saca los triángulos sin superficie (dos esquinas en el mismo punto), ordena los vértices por primer uso y
# guarda diferencias (cada vértice, cuánto se corre del anterior; cada esquina, cuánto le falta para el próximo vértice nuevo), que comprimen mucho mejor.
import base64
import numpy as np

def empacar(v, n, i): # v: enteros de 16 bits (x, y, z), n: enteros de 8 bits, i: esquinas de los triángulos
    v, n, i = np.asarray(v).reshape(-1, 3).astype('i4'), np.asarray(n).reshape(-1, 3).astype('i4'), np.asarray(i).reshape(-1, 3).astype('i8')
    p = np.unique(v, axis=0, return_inverse=True)[1].ravel()[i]; i = i[(p[:, 0] != p[:, 1]) & (p[:, 1] != p[:, 2]) & (p[:, 0] != p[:, 2])].ravel()
    u, primero = np.unique(i, return_index=True); orden = u[np.argsort(primero)]; nuevo = np.empty(len(v), 'i8'); nuevo[orden] = np.arange(len(orden)); i, v, n = nuevo[i], v[orden], n[orden]
    falta = np.maximum.accumulate(np.concatenate([[-1], i]))[:-1] + 1 - i; assert len(v) < 65536 and falta.max() < 65536
    def pasos(a, bits): m = 1 << bits; d = (np.diff(a, axis=0, prepend=np.zeros((1, 3), 'i4')) + m // 2) % m - m // 2; return np.where(d < 0, -2 * d - 1, 2 * d)
    bajo = lambda a: (a & 255).astype('u1').T.tobytes(); a, b, c = pasos(v, 16), pasos(n, 8), falta.reshape(-1, 3)
    return {'v': len(v), 't': len(c), 'd': base64.b64encode(bajo(a) + bajo(a >> 8) + bajo(b) + bajo(c) + bajo(c >> 8)).decode()}
