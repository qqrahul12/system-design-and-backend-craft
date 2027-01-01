package com.rahul.dsa;

public class BinarySearchTree {
    BinaryTreeNode root;

    public BinarySearchTree(BinaryTreeNode root) {
        this.root = root;
    }

    public BinaryTreeNode insert(int val, BinaryTreeNode root) {
        if(root == null) {
            return new BinaryTreeNode(val);
        }
        if(val < root.val) {
            root.left = insert(val, root.left);
        } else {
            root.right = insert(val, root.right);
        }
        return root;
    }
}
