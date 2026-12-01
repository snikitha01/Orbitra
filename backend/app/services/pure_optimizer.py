"""
Pure-Python Numerical Optimization and Minimization Module for ORBITRA.
Zero external Fortran/C-extension dependencies, fully immune to AppLocker/Application Control DLL blocks.
Implements:
1. Golden Section Search (1D bounded scalar minimization)
2. Nelder-Mead Simplex Algorithm (Multivariate nonlinear unconstrained optimization)
"""

import math
from typing import Callable, List, Optional, Tuple

def golden_section_search(
    func: Callable[[float], float],
    a: float,
    b: float,
    tol: float = 1e-4,
    max_iter: int = 50
) -> float:
    """
    Find local minimum of a unimodal 1D function on [a, b] using Golden Section search.
    """
    phi = (1.0 + math.sqrt(5.0)) / 2.0
    resphi = 2.0 - phi
    
    x1 = a + resphi * (b - a)
    x2 = b - resphi * (b - a)
    f1 = func(x1)
    f2 = func(x2)
    
    for _ in range(max_iter):
        if abs(b - a) < tol:
            break
        if f1 < f2:
            b = x2
            x2 = x1
            f2 = f1
            x1 = a + resphi * (b - a)
            f1 = func(x1)
        else:
            a = x1
            x1 = x2
            f1 = f2
            x2 = b - resphi * (b - a)
            f2 = func(x2)
            
    return (a + b) / 2.0

def nelder_mead_minimize(
    func: Callable[[List[float]], float],
    x0: List[float],
    step_size: float = 0.1,
    tol: float = 1e-4,
    max_iter: int = 60
) -> Tuple[List[float], float]:
    """
    Nelder-Mead (Downhill Simplex) multidimensional unconstrained optimization algorithm.
    """
    dim = len(x0)
    # Initialize simplex vertices
    simplex = [list(x0)]
    for i in range(dim):
        vertex = list(x0)
        vertex[i] += step_size
        simplex.append(vertex)
        
    alpha = 1.0   # Reflection
    gamma = 2.0   # Expansion
    rho = 0.5     # Contraction
    sigma = 0.5   # Shrink
    
    for _ in range(max_iter):
        # Evaluate function at each vertex
        scores = [(v, func(v)) for v in simplex]
        scores.sort(key=lambda item: item[1])
        simplex = [item[0] for item in scores]
        f_vals = [item[1] for item in scores]
        
        # Check tolerance (spread of function values)
        if abs(f_vals[-1] - f_vals[0]) < tol:
            break
            
        # Centroid of all vertices except worst
        centroid = [0.0] * dim
        for v in simplex[:-1]:
            for i in range(dim):
                centroid[i] += v[i] / dim
                
        worst = simplex[-1]
        
        # Reflection
        reflected = [centroid[i] + alpha * (centroid[i] - worst[i]) for i in range(dim)]
        f_reflected = func(reflected)
        
        if f_vals[0] <= f_reflected < f_vals[-2]:
            simplex[-1] = reflected
            continue
            
        # Expansion
        if f_reflected < f_vals[0]:
            expanded = [centroid[i] + gamma * (reflected[i] - centroid[i]) for i in range(dim)]
            f_expanded = func(expanded)
            if f_expanded < f_reflected:
                simplex[-1] = expanded
            else:
                simplex[-1] = reflected
            continue
            
        # Contraction
        contracted = [centroid[i] + rho * (worst[i] - centroid[i]) for i in range(dim)]
        f_contracted = func(contracted)
        if f_contracted < f_vals[-1]:
            simplex[-1] = contracted
            continue
            
        # Shrink
        best = simplex[0]
        new_simplex = [best]
        for v in simplex[1:]:
            shrunk = [best[i] + sigma * (v[i] - best[i]) for i in range(dim)]
            new_simplex.append(shrunk)
        simplex = new_simplex
        
    best_x = simplex[0]
    return best_x, func(best_x)
